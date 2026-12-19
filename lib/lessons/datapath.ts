import { BEQ, CONTROL, LW, R, SW, execute, kindOf, type Exec, type Instr, type Kind, type State } from "../datapath";
import type { DatapathView, Frame, Lang, Lesson, Puck, Readout, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);

export const DP_REGS: Record<string, number> = { $s1: 16, $s2: 3, $t0: 0, $t1: 0, $t2: 5, $t3: 5 };
export const DP_MEM: Record<number, number> = { 16: 40, 20: 7 };
const START: State = { pc: 8, regs: DP_REGS, mem: DP_MEM };

/** Every track, and which instruction kinds use it. */
const USES: Record<string, Kind[] | "all"> = {
  pc_im: "all", pc_add4: "all", im_ctrl: "all", im_regs: "all", rf_a: "all", add4_pcsrc: ["R", "lw", "sw"], pcsrc_pc: "all",
  im_rt: ["R", "lw"], im_rd: ["R"], regdst_rf: ["R", "lw"], im_imm: ["lw", "sw", "beq"],
  rf_b: ["R", "beq"], sext_mux: ["lw", "sw"], mux_alu: "all",
  sext_shift: ["beq"], shift_badd: ["beq"], add4_badd: ["beq"], badd_pcsrc: ["beq"],
  alu_dm: ["lw", "sw"], rf_dm: ["sw"], dm_wb: ["lw"], alu_wb: ["R"], wb_rf: ["R", "lw"],
};
const usedBy = (kind: Kind) => Object.keys(USES).filter((t) => USES[t] === "all" || (USES[t] as Kind[]).includes(kind));

/** The seven stops of one trip through the datapath. */
type Phase = "fetch" | "decode" | "read" | "alu" | "memory" | "write" | "next";
const PHASES: Phase[] = ["fetch", "decode", "read", "alu", "memory", "write", "next"];

export function phaseListing(lang: Lang) {
  const t = tr(lang);
  return [
    t("1 fetch    card ← IM[PC],  PC + 4", "1 取指    卡片 ← IM[PC]，PC + 4"),
    t("2 decode   drum turns, switches set", "2 译码    凸轮鼓转动，拨杆就位"),
    t("3 read     registers rs, rt", "3 读寄存器  rs、rt"),
    t("4 ALU      add / sub / and / or / slt", "4 ALU      加 / 减 / 与 / 或 / slt"),
    t("5 memory   lw reads, sw writes", "5 访存    lw 读，sw 写"),
    t("6 write    result → register", "6 写回    结果 → 寄存器"),
    t("7 next PC  PC + 4  or  branch target", "7 下一条  PC + 4 或 分支目标"),
  ];
}

const fmt = (n: number) => String(n);

function sentence(t: T, e: Exec, phase: Phase): string {
  const x = e.instr;
  const k = e.kind;
  const s = e.signals;
  switch (phase) {
    case "fetch":
      return t(`The PC holds ${e.pc}. It opens drawer ${e.pc} of the instruction memory and out comes a card: ${x.text}. At the same time the little adder at the back works out ${e.pc} + 4 = ${e.pcPlus4}, the next instruction's address.`,
        `PC 里是 ${e.pc}。它打开指令存储器的第 ${e.pc} 号抽屉，取出一张卡片：${x.text}。同时后面的小加法器算出 ${e.pc} + 4 = ${e.pcPlus4}，也就是下一条指令的地址。`);
    case "decode": {
      const sw = k === "R"
        ? t("RegDst to rd, ALUSrc to the register, MemtoReg to the ALU", "RegDst 拨向 rd，ALUSrc 拨向寄存器，MemtoReg 拨向 ALU")
        : k === "lw" ? t("RegDst to rt, ALUSrc to the immediate, MemtoReg to memory", "RegDst 拨向 rt，ALUSrc 拨向立即数，MemtoReg 拨向存储器")
        : k === "sw" ? t("ALUSrc to the immediate; RegDst and MemtoReg don't matter, because nothing is written back", "ALUSrc 拨向立即数；RegDst 和 MemtoReg 无所谓，因为不写回")
        : t("ALUSrc to the register, and the Branch gate opens", "ALUSrc 拨向寄存器，Branch 闸门打开");
      return t(`The opcode goes to the control drum, which turns to "${k}". Its cams push every switch at once: ${sw}. Meanwhile the register numbers go to the register file.`,
        `操作码送到控制器凸轮鼓，鼓转到「${k}」。凸轮一下子把所有拨杆拨好：${sw}。同时寄存器编号送进寄存器堆。`);
    }
    case "read":
      return k === "lw"
        ? t(`The register file reads ${x.rs} = ${e.a}. The immediate ${e.imm} is sign-extended to 32 bits and waits at the ALUSrc switch.`, `寄存器堆读出 ${x.rs} = ${e.a}。立即数 ${e.imm} 被符号扩展成 32 位，等在 ALUSrc 拨杆前。`)
        : k === "sw"
          ? t(`The register file reads two values: ${x.rs} = ${e.a} (the base address) and ${x.rt} = ${e.b} (the value to store). The offset ${e.imm} is sign-extended.`, `寄存器堆读出两个数：${x.rs} = ${e.a}（基址）和 ${x.rt} = ${e.b}（要存的数）。偏移 ${e.imm} 做符号扩展。`)
          : k === "beq"
            ? t(`The register file reads ${x.rs} = ${e.a} and ${x.rt} = ${e.b}. The offset ${e.imm} is sign-extended and shifted left by 2 (instructions are 4 bytes apart).`, `寄存器堆读出 ${x.rs} = ${e.a} 和 ${x.rt} = ${e.b}。偏移 ${e.imm} 符号扩展后左移 2 位（指令之间相隔 4 字节）。`)
            : t(`The register file reads ${x.rs} = ${e.a} and ${x.rt} = ${e.b}, both in the same moment.`, `寄存器堆同时读出 ${x.rs} = ${e.a} 和 ${x.rt} = ${e.b}。`);
    case "alu":
      return k === "beq"
        ? t(`The ALU subtracts: ${e.a} − ${e.b} = ${e.aluOut}. ${e.zero ? "The result is 0, so the Zero lamp lights: the two are equal." : "The result isn't 0, so Zero stays dark: not equal."} The branch adder works out ${e.pcPlus4} + ${e.imm}×4 = ${e.target}.`,
          `ALU 做减法：${e.a} − ${e.b} = ${e.aluOut}。${e.zero ? "结果是 0，Zero 灯亮：两数相等。" : "结果不是 0，Zero 灯不亮：不相等。"}分支加法器算出 ${e.pcPlus4} + ${e.imm}×4 = ${e.target}。`)
        : s.ALUSrc === 1
          ? t(`ALUSrc lets the immediate through, so the ALU adds ${e.a} + ${e.aluB} = ${e.aluOut}. That is a memory address, not an answer.`, `ALUSrc 放立即数过去，ALU 算 ${e.a} + ${e.aluB} = ${e.aluOut}。这是一个内存地址，不是最终结果。`)
          : t(`ALUSrc lets the register value through. The ALU control reads the funct field and picks "${e.aluOp}": ${e.a} ${opSign(e.aluOp)} ${e.b} = ${e.aluOut}.`, `ALUSrc 放寄存器的值过去。ALU 控制看 funct 字段，选出「${e.aluOp}」：${e.a} ${opSign(e.aluOp)} ${e.b} = ${e.aluOut}。`);
    case "memory":
      return k === "lw"
        ? t(`MemRead is on: the data memory opens drawer ${e.aluOut} and reads ${e.memRead}.`, `MemRead 打开：数据存储器打开第 ${e.aluOut} 号抽屉，读出 ${e.memRead}。`)
        : k === "sw"
          ? t(`MemWrite is on: ${e.b} goes into drawer ${e.aluOut} of the data memory (it held ${DP_MEM[e.aluOut] ?? 0}).`, `MemWrite 打开：${e.b} 被放进数据存储器第 ${e.aluOut} 号抽屉（原来是 ${DP_MEM[e.aluOut] ?? 0}）。`)
          : t("Memory has nothing to do for this instruction; its gates stay shut.", "这条指令用不到存储器，它的闸门都关着。");
    case "write":
      return e.write
        ? t(`MemtoReg picks ${e.signals.MemtoReg === 1 ? "the memory's value" : "the ALU's result"}, and with RegWrite on, ${e.write.reg} becomes ${e.write.value}.`, `MemtoReg 选中${e.signals.MemtoReg === 1 ? "存储器读出的数" : " ALU 的结果"}，RegWrite 打开，${e.write.reg} 变成 ${e.write.value}。`)
        : t(`RegWrite is off: ${k} changes no register.`, `RegWrite 关着：${k} 不改任何寄存器。`);
    case "next":
      return e.kind === "beq"
        ? e.taken
          ? t(`Branch and Zero are both on, so PCSrc swings to the branch target: the PC becomes ${e.next.pc}, skipping ${e.imm} instructions. All of this was one clock.`, `Branch 和 Zero 都是 1，PCSrc 拨向分支目标：PC 变成 ${e.next.pc}，跳过了 ${e.imm} 条指令。以上全部发生在一个时钟周期里。`)
          : t(`Zero is off, so PCSrc stays on PC + 4: the PC becomes ${e.next.pc}. No jump. All of this was one clock.`, `Zero 是 0，PCSrc 留在 PC + 4：PC 变成 ${e.next.pc}，不跳。以上全部发生在一个时钟周期里。`)
        : t(`PCSrc stays on PC + 4, so at the clock edge the PC becomes ${e.next.pc}. Everything you just watched happened inside one clock.`, `PCSrc 留在 PC + 4，时钟沿一到，PC 变成 ${e.next.pc}。刚才看到的这一切，都发生在同一个时钟周期里。`);
  }
}

function opSign(op: string) {
  return ({ add: "+", sub: "−", and: "AND", or: "OR", slt: "<" } as Record<string, string>)[op] ?? op;
}

const PHASE_NAME: Record<Phase, [string, string]> = {
  fetch: ["FETCH", "取指"], decode: ["DECODE", "译码"], read: ["READ", "读寄存器"], alu: ["ALU", "ALU"], memory: ["MEMORY", "访存"], write: ["WRITE BACK", "写回"], next: ["NEXT PC", "下一条"],
};

/** What moves on each phase: the tracks that carry something, and the pucks on them. */
function traffic(e: Exec, phase: Phase): Puck[] {
  const x = e.instr;
  const k = e.kind;
  const p = (track: string, label: string, tone: Tone = "live", start = 0): Puck => ({ track, label, tone, start });
  switch (phase) {
    case "fetch": return [p("pc_im", fmt(e.pc)), p("pc_add4", fmt(e.pc))];
    case "decode": return [
      p("im_ctrl", "op"),
      p("im_regs", x.rs),
      ...(k === "R" ? [p("im_rt", x.rt, "live", 0.1), p("im_rd", x.rd!, "live", 0.2)] : k === "lw" ? [p("im_rt", x.rt, "live", 0.1)] : [p("im_regs", x.rt, "live", 0.25)]),
      ...(e.imm !== null ? [p("im_imm", fmt(e.imm), "live", 0.15)] : []),
    ];
    case "read": return [
      p("rf_a", fmt(e.a)),
      ...(k === "R" || k === "beq" ? [p("rf_b", fmt(e.b), "live", 0.1)] : []),
      ...(k === "lw" || k === "sw" ? [p("sext_mux", fmt(e.imm!), "live", 0.2)] : []),
      ...(k === "beq" ? [p("sext_shift", fmt(e.imm!), "live", 0.2)] : []),
    ];
    case "alu": return [
      p("mux_alu", fmt(e.aluB)),
      ...(k === "beq" ? [p("shift_badd", fmt(e.imm! * 4), "live", 0.1), p("add4_badd", fmt(e.pcPlus4), "live", 0)] : []),
    ];
    case "memory": return k === "lw" ? [p("alu_dm", fmt(e.aluOut))] : k === "sw" ? [p("alu_dm", fmt(e.aluOut)), p("rf_dm", fmt(e.b), "live", 0.05)] : [];
    case "write": return e.write ? [p(e.signals.MemtoReg === 1 ? "dm_wb" : "alu_wb", fmt(e.write.value)), p("wb_rf", fmt(e.write.value), "done", 0.45)] : [];
    case "next": return e.kind === "beq" && e.taken
      ? [p("badd_pcsrc", fmt(e.target!)), p("pcsrc_pc", fmt(e.next.pc), "done", 0.35)]
      : [p("add4_pcsrc", fmt(e.pcPlus4)), p("pcsrc_pc", fmt(e.next.pc), "done", 0.35)];
  }
}

const dash = "—";
/** What sits at each switch's inputs at stop i: a value appears only once it has been worked out. */
function muxesOf(e: Exec, i: number): NonNullable<DatapathView["muxes"]> {
  const x = e.instr;
  const by = (stop: number, v: string) => (i >= stop ? v : "");
  const aluIn = by(3, fmt(e.aluOut));
  const memIn = e.memRead === null ? dash : by(4, fmt(e.memRead));
  const target = e.target === null ? dash : by(3, fmt(e.target));
  return {
    regdst: { inputs: [x.rt, x.rd ?? dash], out: e.write ? e.write.reg : dash },
    alusrc: { inputs: [by(2, fmt(e.b)), e.imm === null ? dash : by(2, fmt(e.imm))], out: by(2, fmt(e.aluB)) },
    memtoreg: { inputs: [aluIn, memIn], out: e.write ? by(e.signals.MemtoReg === 1 ? 4 : 3, fmt(e.write.value)) : dash },
    pcsrc: { inputs: [fmt(e.pcPlus4), target], out: by(e.kind === "beq" ? 3 : 0, fmt(e.next.pc)) },
  };
}

const regsOf = (s: State, lit?: string, tone: Tone = "done") => Object.entries(s.regs).map(([name, value]) => ({ name, value, tone: name === lit ? tone : ("idle" as Tone) }));
const memOf = (s: State, lit?: number, tone: Tone = "done") => Object.entries(s.mem).map(([a, value]) => ({ addr: Number(a), value, tone: Number(a) === lit ? tone : ("idle" as Tone) }));

/** The frames of one instruction's trip, starting from state s. */
export function tripFrames(lang: Lang, x: Instr, s: State, intro: [string, string]): Frame[] {
  const t = tr(lang);
  const e = execute(x, s);
  const kind = kindOf(x);
  const used = usedBy(kind);
  const idle = Object.keys(USES).filter((k) => !used.includes(k));
  const frames: Frame[] = [];
  const seen: string[] = [];
  const readoutsAt = (phase: Phase | null): Readout[] => {
    const i = phase ? PHASES.indexOf(phase) : -1;
    return [
      { label: "PC", value: fmt(i >= 6 ? e.next.pc : e.pc), tone: i === 6 ? "done" : i === 0 ? "live" : undefined },
      { label: t("instruction", "指令"), value: i >= 0 ? x.text : "—", tone: i === 0 ? "live" : undefined },
      { label: "ALU", value: i >= 3 ? `${e.aluOp} → ${e.aluOut}` : "—", tone: i === 3 ? "live" : undefined },
      { label: "RegWrite", value: i >= 1 ? fmt(e.signals.RegWrite as number) : "—", tone: i >= 1 && e.signals.RegWrite === 1 ? "live" : undefined },
      { label: "MemWrite", value: i >= 1 ? fmt(e.signals.MemWrite as number) : "—", tone: i >= 1 && e.signals.MemWrite === 1 ? "change" : undefined },
    ];
  };
  const base = (): Omit<DatapathView, "live" | "pucks"> => ({
    kind: "datapath", card: null, decoded: null, signals: CONTROL.R, pc: e.pc, used: [], idle: [], alu: null,
    rf: { read: false, write: false }, dm: { read: false, write: false }, pcLit: false, regs: regsOf(s), mem: memOf(s), muxes: null,
  });

  frames.push({
    op: t("READY", "准备"), tone: "idle", note: t(intro[0], intro[1]), line: null,
    readouts: readoutsAt(null), status: { text: t(`next: ${x.text}`, `下一条：${x.text}`), tone: "idle" },
    view: { ...base(), live: [], pucks: [] },
  });

  PHASES.forEach((phase, i) => {
    const pucks = traffic(e, phase);
    const live = [...new Set(pucks.map((p) => p.track))];
    const decoded = i >= 1;
    const after = (n: number) => i >= n;
    const view: DatapathView = {
      kind: "datapath",
      card: x.text,
      decoded: decoded ? kind : null,
      signals: decoded ? e.signals : CONTROL.R,
      pc: after(6) ? e.next.pc : e.pc,
      live,
      used: [...seen],
      idle: decoded ? idle : [],
      pucks,
      alu: after(3) ? { op: e.aluOp, out: fmt(e.aluOut), zero: e.kind === "beq" ? e.zero : null } : null,
      rf: { read: phase === "read", write: phase === "write" && !!e.write },
      dm: { read: phase === "memory" && kind === "lw", write: phase === "memory" && kind === "sw" },
      pcLit: phase === "next",
      regs: after(5) && e.write ? regsOf(e.next, e.write.reg, phase === "write" ? "done" : "idle") : regsOf(s),
      muxes: decoded ? muxesOf(e, i) : null,
      mem: after(4) && e.memWrite ? memOf(e.next, e.memWrite.addr, phase === "memory" ? "change" : "idle") : memOf(s, kind === "lw" && phase === "memory" ? e.aluOut : undefined, "live"),
    };
    seen.push(...live.filter((l) => !seen.includes(l)));
    const skipped = (phase === "memory" && !(kind === "lw" || kind === "sw")) || (phase === "write" && !e.write);
    frames.push({
      op: t(PHASE_NAME[phase][0], PHASE_NAME[phase][1]),
      tone: skipped ? "dim" : phase === "next" || phase === "write" ? "done" : phase === "memory" && kind === "sw" ? "change" : "live",
      note: sentence(t, e, phase),
      line: i,
      readouts: readoutsAt(phase),
      status: phase === "next"
        ? { text: t(`done in one clock · PC = ${e.next.pc}`, `一个周期完成 · PC = ${e.next.pc}`), tone: "done" }
        : { text: t(`${x.text} · stop ${i + 1} of 7`, `${x.text} · 第 ${i + 1} / 7 站`), tone: skipped ? "idle" : "live" },
      view,
    });
  });
  return frames;
}

export const FREE_INSTRS: { key: string; instr: Instr }[] = [
  { key: "add", instr: R("add", "$t1", "$s1", "$s2") },
  { key: "sub", instr: R("sub", "$t1", "$s1", "$s2") },
  { key: "slt", instr: R("slt", "$t1", "$s2", "$s1") },
  { key: "lw", instr: LW("$t0", 4, "$s1") },
  { key: "sw", instr: SW("$s2", 0, "$s1") },
  { key: "beq =", instr: BEQ("$t2", "$t3", 2) },
  { key: "beq ≠", instr: BEQ("$s1", "$s2", 2) },
];

export function datapathFree(lang: Lang, key: string): Frame[] {
  const x = FREE_INSTRS.find((f) => f.key === key)!.instr;
  return tripFrames(lang, x, START, [`Next up: ${x.text}. Watch which tracks it uses and which switches the drum sets.`, `下一条：${x.text}。看它走哪些轨道，凸轮鼓怎么拨拨杆。`]);
}

export function datapathLessons(lang: Lang): Lesson[] {
  const t = tr(lang);
  const listing = phaseListing(lang);
  const lesson = (slug: string, title: [string, string], question: [string, string], x: Instr, intro: [string, string]): Lesson => ({
    slug,
    module: "single-cycle",
    title: t(...title),
    question: t(...question),
    subject: t(`single-cycle datapath · ${x.text}`, `单周期数据通路 · ${x.text}`),
    listingLabel: t("one clock, seven stops", "一个周期，七站"),
    listing,
    build: () => tripFrames(lang, x, START, intro),
  });
  return [
    lesson("one-clock-trip", ["One clock, one trip", "一个周期走一趟"], ["What actually happens inside the CPU when it runs add?", "CPU 执行一条 add，里面到底发生了什么？"], R("add", "$t1", "$s1", "$s2"),
      ["This bench is a whole CPU. Pucks carry numbers along the tracks; switches decide which track goes through; the drum at the back is the control unit. Let's run add $t1, $s1, $s2.", "这张工作台就是一整个 CPU。小圆盘在轨道上运数，拨杆决定哪条轨道接通，后面那个鼓就是控制器。我们来跑一条 add $t1, $s1, $s2。"]),
    lesson("load-word", ["lw: the longest road", "lw：最长的一条路"], ["Why is lw the slowest instruction in a single-cycle CPU?", "为什么 lw 是单周期 CPU 里最慢的指令？"], LW("$t0", 4, "$s1"),
      ["lw $t0, 4($s1) loads a word from memory. It is the only instruction that uses every unit on the bench, so the clock has to be long enough for it.", "lw $t0, 4($s1) 从内存取一个字。它是唯一一条要用到台上所有部件的指令，所以时钟周期必须长到够它走完。"]),
    lesson("store-word", ["sw: no write-back", "sw：不写回"], ["sw also uses memory. What does it do differently from lw?", "sw 也用到存储器，它和 lw 有什么不同？"], SW("$s2", 0, "$s1"),
      ["sw $s2, 0($s1) stores a register into memory. Watch the second register value take a track lw never uses, and the write-back switch stay idle.", "sw $s2, 0($s1) 把寄存器存进内存。注意第二个寄存器的值走了一条 lw 从来不走的轨道，而写回拨杆闲着。"]),
    lesson("branch-equal", ["beq: where does the PC go?", "beq：PC 往哪儿走？"], ["How does the CPU decide whether to jump?", "CPU 怎么决定跳不跳？"], BEQ("$t2", "$t3", 2),
      ["beq $t2, $t3, 2 jumps two instructions ahead if $t2 equals $t3. Both are 5. The ALU will subtract, and its Zero lamp decides where the PC goes.", "beq $t2, $t3, 2：如果 $t2 等于 $t3，就往后跳两条指令。两个都是 5。ALU 会做减法，它的 Zero 灯决定 PC 往哪儿走。"]),
  ];
}
