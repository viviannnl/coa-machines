import { STAGES, alu, diagram, lw, simulate, sw, type Cycle, type Instr } from "../pipeline";
import type { Frame, Lang, Lesson, PipelineView, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);

export const REGS = { $s1: 16, $s2: 3, $s3: 2, $s4: 6, $s5: 12, $s6: 9, $s7: 0, $t0: 0, $t1: 0, $t2: 0, $t3: 0 };
export const MEM = { 16: 40, 20: 7 };

export const PROGRAMS = {
  independent: [alu("add", "$t0", "$s1", "$s2"), alu("sub", "$t1", "$s3", "$s4"), alu("and", "$t2", "$s5", "$s6"), alu("or", "$t3", "$s1", "$s6"), alu("add", "$s7", "$s2", "$s3")],
  dependent: [alu("add", "$t0", "$s1", "$s2"), alu("sub", "$t1", "$t0", "$s3"), alu("and", "$t2", "$t0", "$s4"), alu("or", "$t3", "$s5", "$s6")],
  loadUse: [lw("$t0", 0, "$s1"), alu("add", "$t1", "$t0", "$s2"), sw("$t1", 4, "$s1")],
};

const at = (c: Cycle, s: number) => {
  const slot = c.stages[s];
  return slot && slot.kind === "instr" ? slot.i : null;
};

/** One plain sentence (two at most) for what this clock did, picked by what matters most. */
function narrate(t: T, p: Instr[], c: Cycle, prev: Cycle | null): { note: string; op: string; tone: Tone } {
  const name = (i: number) => p[i]!.op;
  const op = t(`CLOCK ${c.n}`, `第 ${c.n} 拍`);
  const parts: string[] = [];
  let tone: Tone = "idle";
  if (prev?.hazard) {
    parts.push(t(`${name(prev.hazard.consumer)} is still waiting in ID, so an empty tray (a bubble) rolls into EX in its place.`, `${name(prev.hazard.consumer)} 还在 ID 等，于是一个空托盘（气泡）代替它进了 EX。`));
    tone = "change";
  }
  if (c.hazard) {
    const h = c.hazard;
    const where = STAGES[c.stages.findIndex((s) => s?.kind === "instr" && s.i === h.producer)];
    parts.push(
      h.kind === "load-use"
        ? t(`${name(h.consumer)} needs ${h.reg}, but lw is only in EX: the value comes out of memory a stage later. ${name(h.consumer)} must wait one clock in ID.`, `${name(h.consumer)} 要用 ${h.reg}，但 lw 才到 EX：这个数要再过一站才从内存里取出来。${name(h.consumer)} 只能在 ID 等一拍。`)
        : t(`${name(h.consumer)} needs ${h.reg}, but ${name(h.producer)} is only in ${where} and hasn't written it back. ${name(h.consumer)} holds in ID, and IF holds behind it.`, `${name(h.consumer)} 要用 ${h.reg}，但 ${name(h.producer)} 才到 ${where}，还没写回。${name(h.consumer)} 停在 ID，后面的 IF 也跟着停。`),
    );
    tone = "change";
  }
  for (const f of c.forwards) {
    parts.push(
      f.path === "EX/MEM"
        ? t(`The bypass belt carries ${f.reg} = ${f.value} from the EX/MEM latch straight back into EX, so ${name(f.consumer)} doesn't wait.`, `旁路传送带把 ${f.reg} = ${f.value} 从 EX/MEM 锁存器直接送回 EX，${name(f.consumer)} 不用等。`)
        : t(`The long bypass belt carries ${f.reg} = ${f.value} from the MEM/WB latch back into EX for ${name(f.consumer)}.`, `长的那条旁路把 ${f.reg} = ${f.value} 从 MEM/WB 锁存器送回 EX，交给 ${name(f.consumer)}。`),
    );
    if (tone === "idle") tone = "live";
  }
  if (c.write && c.read && c.read.regs.includes(c.write.reg)) {
    parts.push(t(`${name(c.write.i)} writes ${c.write.reg} = ${c.write.value} in the first half of the clock, and ${name(c.read.i)} reads it in the second half: no wait needed.`, `${name(c.write.i)} 在这一拍的前半拍写入 ${c.write.reg} = ${c.write.value}，${name(c.read.i)} 在后半拍读出：不用再等。`));
    if (tone === "idle") tone = "done";
  }
  if (!parts.length) {
    const fetched = at(c, 0);
    const done = at(c, 4);
    if (c.n === 1) parts.push(t(`The first clock: ${name(0)} is fetched into IF. Every tick moves every tray one station.`, `第一拍：${name(0)} 被取进 IF。之后每一拍，所有托盘一起前进一站。`));
    else if (fetched !== null && done !== null) parts.push(t(`All five stations are busy: ${name(fetched)} enters IF while ${name(done)} finishes in WB. One instruction completes per clock.`, `五个工位都在忙：${name(fetched)} 进了 IF，${name(done)} 在 WB 完成。每拍完成一条指令。`));
    else if (fetched !== null) parts.push(t(`${name(fetched)} enters IF; the trays ahead move one station on.`, `${name(fetched)} 进入 IF，前面的托盘各自前进一站。`));
    else if (done !== null) parts.push(t(`No more to fetch. ${name(done)} writes back and finishes.`, `没有新指令可取了。${name(done)} 写回，完成。`));
    else parts.push(t("The trays move one station on.", "托盘前进一站。"));
    if (done !== null) tone = "done";
  }
  return { note: parts.slice(0, 2).join(" "), op, tone };
}

interface Spec {
  slug: string;
  program: Instr[];
  forwarding: boolean;
  title: [string, string];
  question: [string, string];
  intro: [string, string];
  outro: (end: Cycle, n: number) => [string, string];
}

function lesson(lang: Lang, s: Spec): Lesson {
  const t = tr(lang);
  const p = s.program;
  return {
    slug: s.slug,
    module: "pipeline",
    title: t(...s.title),
    question: t(...s.question),
    subject: t(`5-stage pipeline · forwarding ${s.forwarding ? "on" : "off"}`, `五级流水线 · 旁路${s.forwarding ? "开" : "关"}`),
    listingLabel: t("the program", "程序"),
    listing: p.map((x) => x.text),
    build: () => pipelineFrames(lang, s),
  };
}

/** Every clock of one run as a frame: the machine's view, the narration and the readings. */
export function pipelineFrames(lang: Lang, s: Pick<Spec, "program" | "forwarding" | "intro" | "outro">): Frame[] {
  const t = tr(lang);
  const p = s.program;
  const { cycles } = simulate(p, REGS, { forwarding: s.forwarding }, MEM);
  const rows = diagram(cycles, p.length);
  const last = cycles[cycles.length - 1]!;
  const frames: Frame[] = cycles.map((c, k) => {
    const prev = k ? cycles[k - 1]! : null;
    const said = k === 0 ? { note: t(...s.intro), op: t("READY", "就绪"), tone: "idle" as Tone } : narrate(t, p, c, prev);
    const tones: Tone[] = p.map((_, i) => {
      if (c.hazard?.consumer === i) return "change";
      if (c.hazard?.producer === i) return "live";
      if (c.forwards.some((f) => f.consumer === i || f.producer === i)) return "live";
      if (c.write?.i === i && c.read && c.read.regs.includes(c.write.reg)) return "live";
      if (c.read?.i === i && c.write && c.read.regs.includes(c.write.reg)) return "live";
      if (at(c, 4) === i) return "done";
      return "idle";
    });
    const focus = c.hazard?.consumer ?? c.forwards[0]?.consumer ?? (c.read && c.write && c.read.regs.includes(c.write.reg) ? c.read.i : at(c, 1) ?? at(c, 0));
    const view: PipelineView = {
      kind: "pipeline",
      cycle: c.n,
      stages: c.stages,
      program: p.map((x) => ({ name: x.op, text: x.text })),
      tones,
      forwarding: s.forwarding,
      hold: c.hazard !== null,
      bypass: c.forwards.map((f) => ({ path: f.path, reg: f.reg, value: f.value })),
      write: c.write ? { reg: c.write.reg, value: c.write.value } : null,
      read: c.read !== null,
      diagram: { rows: rows.map((r) => r.slice(1, c.n + 1)), cycles: last.n },
    };
    const end = k === cycles.length - 1;
    const status = c.hazard
      ? { text: t(`stall · waiting for ${c.hazard.reg}`, `停顿 · 等待 ${c.hazard.reg}`), tone: "change" as Tone }
      : c.forwards.length
        ? { text: t(`forward ${c.forwards.map((f) => f.reg).join(", ")} ← ${c.forwards.map((f) => f.path).join(", ")}`, `旁路 ${c.forwards.map((f) => f.reg).join("、")} ← ${c.forwards.map((f) => f.path).join("、")}`), tone: "live" as Tone }
        : end
          ? { text: t(`done · ${c.n} cycles`, `完成 · 共 ${c.n} 拍`), tone: "done" as Tone }
          : { text: t("running · one station per clock", "运行中 · 每拍前进一站"), tone: "idle" as Tone };
    const note = end ? `${said.note} ${t(...s.outro(c, p.length))}` : said.note;
    return {
      op: end ? t("DONE", "完成") : said.op,
      tone: end ? "done" : said.tone,
      note,
      line: k === 0 ? null : focus ?? null,
      probe: k === 0 ? undefined : { label: `${t("clock", "时钟")} ${c.n}  ·  ${STAGES.map((n, i) => { const x = c.stages[i]; return `${n} ${x ? (x.kind === "bubble" ? "○" : p[x.i]!.op) : "·"}`; }).join("  ")}`, tone: c.hazard ? "change" : "live" },
      status,
      readouts: [
        { label: t("clock", "时钟周期"), value: String(c.n), tone: c.hazard ? "change" : "live", big: true },
        { label: t("finished", "已完成"), value: `${c.retired} / ${p.length}`, tone: c.retired === p.length ? "done" : "idle" },
        { label: t("stalls", "停顿"), value: String(c.stalls), tone: c.stalls ? "change" : "idle" },
        { label: t("forwarding", "旁路"), value: s.forwarding ? t("on", "开") : t("off", "关"), tone: s.forwarding ? "live" : "dim" },
        { label: t("unpipelined", "不流水"), value: t(`${p.length * 5} cyc`, `${p.length * 5} 拍`), tone: "dim" },
      ],
      view,
    };
  });
  return frames;
}

export const pipelineLessons = (lang: Lang): Lesson[] => [
  lesson(lang, {
    slug: "one-station-per-clock",
    program: PROGRAMS.independent,
    forwarding: true,
    title: ["One station per clock", "一拍走一站"],
    question: ["Each instruction takes five steps. Why don't five instructions take twenty-five?", "一条指令要走五步，为什么五条指令用不了 25 个周期？"],
    intro: [
      "Five stations in a row: fetch (IF), decode and read registers (ID), compute (EX), memory (MEM), write back (WB). Five independent instructions wait at the hopper.",
      "一排五个工位：取指 IF、译码读寄存器 ID、运算 EX、访存 MEM、写回 WB。五条互不相关的指令在料斗里排队。",
    ],
    outro: (end, n) => [
      `${end.n} cycles instead of ${n * 5}: once the line is full, one instruction finishes every clock.`,
      `只用了 ${end.n} 拍，而不是 ${n * 5} 拍：流水线填满以后，每一拍完成一条指令。`,
    ],
  }),
  lesson(lang, {
    slug: "waiting-for-a-result",
    program: PROGRAMS.dependent,
    forwarding: false,
    title: ["Waiting for a result", "数据冒险：等结果"],
    question: ["What if an instruction needs a number the one ahead of it hasn't finished?", "如果下一条指令要用的数，上一条还没算完呢？"],
    intro: [
      "add computes $t0, and sub and and both need it. There is no bypass belt yet: a value only counts once it is written back to the register file.",
      "add 算出 $t0，紧跟着的 sub 和 and 都要用它。现在还没有旁路传送带：一个值只有写回寄存器堆以后才能用。",
    ],
    outro: (end) => [
      `${end.n} cycles, ${end.stalls} of them spent waiting. The register file's write-then-read clock saved a third stall.`,
      `共 ${end.n} 拍，其中 ${end.stalls} 拍在等待。寄存器堆“前半拍写、后半拍读”，省掉了第三个停顿。`,
    ],
  }),
  lesson(lang, {
    slug: "the-bypass-belt",
    program: PROGRAMS.dependent,
    forwarding: true,
    title: ["The bypass belt", "旁路：抄近路"],
    question: ["The answer exists as soon as EX is done. Why wait for it to be written back?", "结果在 EX 之后就已经有了，为什么非要等它写回？"],
    intro: [
      "The same program, now with forwarding: two short belts run from the EX/MEM and MEM/WB latches back to the input of EX.",
      "还是同一段程序，这次打开旁路：两条短传送带从 EX/MEM 和 MEM/WB 锁存器通回 EX 的入口。",
    ],
    outro: (end) => [
      `${end.n} cycles and ${end.stalls} stalls, two clocks faster than without forwarding.`,
      `共 ${end.n} 拍，停顿 ${end.stalls} 次，比没有旁路时快了两拍。`,
    ],
  }),
  lesson(lang, {
    slug: "load-use",
    program: PROGRAMS.loadUse,
    forwarding: true,
    title: ["Load-use", "Load-use 冒险"],
    question: ["Why can't forwarding save an instruction that uses a value just loaded?", "为什么刚 load 出来的数，旁路也救不了紧跟着的那条指令？"],
    intro: [
      "lw fetches $t0 from memory, and the very next add needs it. Forwarding is on.",
      "lw 从内存里取出 $t0，紧跟着的 add 马上就要用。旁路是开着的。",
    ],
    outro: (end) => [
      `${end.n} cycles with ${end.stalls} stall: a loaded value exists only after MEM, one stage too late for the next instruction's EX. Compilers try to put an unrelated instruction in that slot.`,
      `共 ${end.n} 拍，停顿 ${end.stalls} 次：load 的值要过了 MEM 才有，赶不上下一条指令的 EX。编译器会尽量往这个空位里塞一条不相关的指令。`,
    ],
  }),
];

export type ProgramKey = keyof typeof PROGRAMS;

/** Free play after a lesson: any of the three programs, forwarding on or off, clocked in a loop. */
export function freeRun(lang: Lang, key: ProgramKey, forwarding: boolean): Frame[] {
  return pipelineFrames(lang, {
    program: PROGRAMS[key],
    forwarding,
    intro: ["The line is empty. The clock is about to tick.", "流水线是空的，时钟马上开始走。"],
    outro: (end, n) => [`${n} instructions in ${end.n} cycles, ${end.stalls} stalls.`, `${n} 条指令，用了 ${end.n} 拍，停顿 ${end.stalls} 次。`],
  });
}
