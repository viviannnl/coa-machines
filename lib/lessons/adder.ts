import { ripple, settleTime, type Bit } from "../adder";
import type { AdderView, Frame, Lang, Lesson, Readout, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);

export const TOTAL = settleTime(4);
const bits = (v: number) => v.toString(2).padStart(4, "0");

/** The sum as far as it has settled: unsettled columns read "?". */
export function sumText(a: number, b: number, cin: Bit, time: number) {
  const r = ripple(a, b, cin);
  return r.cols.map((c) => (time >= c.sumAt ? String(c.s) : "?")).reverse().join("");
}

function frameOf(lang: Lang, op: string, note: string, view: Omit<AdderView, "kind">, line: number | null = null, tone: Tone = "live"): Frame {
  const t = tr(lang);
  const r = ripple(view.a, view.b, view.cin);
  const settled = view.time >= r.total;
  const s = sumText(view.a, view.b, view.cin, view.time);
  const readouts: Readout[] = [
    { label: "A", value: `${bits(view.a)} (${view.a})` },
    { label: "B", value: `${bits(view.b)} (${view.b})` },
    { label: "Cin", value: String(view.cin) },
    { label: "S", value: settled ? `${s} (${r.sum})` : s, tone: settled ? "done" : "live" },
    { label: "C", value: settled ? String(r.cout) : "?", tone: settled && r.cout ? "live" : undefined },
    { label: "V", value: settled ? String(r.v) : "?", tone: settled && r.v ? "change" : undefined },
    { label: t("gate delays", "门延迟"), value: `${Math.min(view.time, r.total)} / ${r.total}` },
  ];
  return {
    op,
    tone,
    note,
    line,
    readouts,
    status: settled
      ? { text: t(`settled · ${bits(view.a)} + ${bits(view.b)}${view.cin ? " + 1" : ""} = ${bits(r.sum)}${r.cout ? ", carry out 1" : ""}`, `已稳定 · ${bits(view.a)} + ${bits(view.b)}${view.cin ? " + 1" : ""} = ${bits(r.sum)}${r.cout ? "，向外进位 1" : ""}`), tone: r.v ? "change" : "done" }
      : { text: t(`settling · ${view.time} of ${r.total} gate delays`, `还在稳定 · ${view.time} / ${r.total} 个门延迟`), tone: "live" },
    view: { kind: "adder", ...view },
  };
}

export function adderLessons(lang: Lang): Lesson[] {
  const t = tr(lang);
  const rules = [
    "S    = A ⊕ B ⊕ Cin",
    "Cout = A·B + Cin·(A ⊕ B)",
    t("each column waits for the carry on its right", "每一列都要等右边送来的进位"),
    t("4 bits: 9 gate delays · 32 bits: 65", "4 位：9 个门延迟 · 32 位：65 个"),
  ];
  const base = { listingLabel: t("full adder, and the ripple", "全加器，和逐级进位"), listing: rules, module: "ripple-adder" };
  const subject = t("4-bit ripple-carry adder", "4 位行波进位加法器");

  const oneColumn: Lesson = {
    ...base,
    slug: "one-column",
    title: t("One column", "一列竖式"),
    question: t("How does a circuit add 1 + 1?", "电路是怎么算 1 + 1 的？"),
    subject,
    build: () => [
      frameOf(lang, t("READY", "准备"), t("Four blocks, one per column, like column addition on paper: bit 0 is on the right. The pegs on top are the inputs A and B (raised = 1); the window on the front shows that column's sum.", "四个方块，一个方块管一列，就像纸上列竖式：最右边是第 0 位。顶上的小柱是输入 A 和 B（升起 = 1），正面的小窗显示这一列的和。"), { a: 0, b: 0, cin: 0, time: TOTAL, focus: 0 }, null, "idle"),
      frameOf(lang, "1 + 0", t("Raise A₀. 1 + 0 = 1: the window shows 1 and no carry leaves the block.", "把 A₀ 升起来。1 + 0 = 1：小窗显示 1，没有进位出去。"), { a: 1, b: 0, cin: 0, time: TOTAL, focus: 0 }, 0),
      frameOf(lang, "1 + 1", t("Raise B₀ too. 1 + 1 = 2, which is 10 in binary: this column writes 0 and sends a carry of 1 left. Column 1 adds it: 0 + 0 + 1 = 1. So 0001 + 0001 = 0010.", "再把 B₀ 升起来。1 + 1 = 2，二进制写成 10：这一列写 0，向左送出进位 1。第 1 列把它加上：0 + 0 + 1 = 1。所以 0001 + 0001 = 0010。"), { a: 1, b: 1, cin: 0, time: TOTAL, focus: 0 }, 1),
      frameOf(lang, "1 + 1 + 1", t("A block actually adds three bits: A, B and the carry coming in from the right (here from the Cin dispenser). 1 + 1 + 1 = 3 = 11: sum 1, carry 1. That is why it's called a full adder.", "一个方块其实加的是三个位：A、B，和从右边送进来的进位（这里来自 Cin 发球器）。1 + 1 + 1 = 3 = 11：和是 1，进位也是 1。所以它叫「全加器」。"), { a: 1, b: 1, cin: 1, time: TOTAL, focus: 0 }, 1),
      frameOf(lang, t("THE RULES", "两条规则"), t("Every block follows two rules. The sum is 1 when an odd number of its three inputs are 1 (that's XOR). The carry is 1 when at least two of them are 1.", "每个方块只守两条规则：三个输入里有奇数个 1，和就是 1（这就是异或）；至少有两个 1，进位就是 1。"), { a: 1, b: 1, cin: 1, time: TOTAL, focus: null }, 1, "done"),
    ],
  };

  const rippleLesson = (): Frame[] => {
    const a = 0b0011;
    const b = 0b0011;
    const r = ripple(a, b, 0);
    const v = (time: number) => ({ a, b, cin: 0 as Bit, time, focus: null });
    const col = (i: number) => {
      const c = r.cols[i]!;
      return t(`Column ${i}: ${c.a} + ${c.b} + ${c.cin} = ${c.a + c.b + c.cin}, so it writes ${c.s}${c.cout ? " and rolls a carry of 1 left" : " and sends a carry of 0 left"}.`, `第 ${i} 列：${c.a} + ${c.b} + ${c.cin} = ${c.a + c.b + c.cin}，写下 ${c.s}${c.cout ? "，向左滚出进位 1" : "，向左送出进位 0"}。`);
    };
    return [
      frameOf(lang, "t = 0", t("0011 + 0011 (3 + 3). The inputs are set at t = 0 and all four blocks start at once, but only column 0 already knows its carry-in (0). The others show ? because they are still waiting.", "0011 + 0011（3 + 3）。输入在 t = 0 时刻一起送到，四个方块同时开始算，但只有第 0 列知道自己的进位（0）。其余三列显示 ?，因为它们还在等。"), v(0), 2, "idle"),
      frameOf(lang, "t = 2", t(`After 2 gate delays: ${col(0)} Columns 1 to 3 still can't finish.`, `2 个门延迟之后：${col(0)}第 1 到 3 列还算不完。`), v(2), 2),
      frameOf(lang, "t = 4", t(`The carry reaches column 1 at t = 3. ${col(1)}`, `进位在 t = 3 时到达第 1 列。${col(1)}`), v(4), 2),
      frameOf(lang, "t = 6", t(`Column 2 gets its carry at t = 5. ${col(2)}`, `第 2 列在 t = 5 时拿到进位。${col(2)}`), v(6), 2),
      frameOf(lang, "t = 9", t(`Column 3 gets its carry at t = 7. ${col(3)} At t = 9 everything has settled: 0011 + 0011 = ${bits(r.sum)}, which is ${r.sum}.`, `第 3 列在 t = 7 时拿到进位。${col(3)}到 t = 9，全部稳定：0011 + 0011 = ${bits(r.sum)}，也就是 ${r.sum}。`), v(9), 2, "done"),
      frameOf(lang, t("RIPPLE", "逐级进位"), t("Each column had to wait for the one on its right. The carry rippled from right to left like a wave, which is why this is called a ripple-carry adder.", "每一列都得等右边那一列。进位像波浪一样从右往左一级一级传过去，所以叫「行波进位加法器」。"), v(9), 2, "done"),
    ];
  };

  const slow = (): Frame[] => {
    const v = (a: number, b: number, time: number) => ({ a, b, cin: 0 as Bit, time, focus: null });
    return [
      frameOf(lang, t("READY", "准备"), t("0111 is +7, the largest positive 4-bit number. Add 0001 and watch the carry travel the whole row.", "0111 是 +7，4 位里最大的正数。加上 0001，看进位一路滚到头。"), v(0b0111, 0b0001, 0), null, "idle"),
      frameOf(lang, "0111 + 0001", t("1 + 1 makes a carry, and every column after it gets 1 + 0 + carry: another carry. The ball rolls through all four blocks, and the result settles only at t = 9: 1000.", "1 + 1 产生进位，之后每一列都是 1 + 0 + 进位，又产生进位。小球滚过全部四个方块，结果直到 t = 9 才稳定：1000。"), v(0b0111, 0b0001, TOTAL), 3, "live"),
      frameOf(lang, t("OVERFLOW", "溢出"), t("As unsigned, 7 + 1 = 8 is right. As signed it reads −8: wrong. The carry into the top column (1) differs from the carry out of it (0), so the V lamp lights, the same overflow lamp as in module 01.", "按无符号看，7 + 1 = 8，没错。按有符号看却成了 −8，错了。进入最高列的进位（1）和从最高列出去的进位（0）不一样，于是 V 灯亮了，和模块 01 里的溢出灯是同一个东西。"), v(0b0111, 0b0001, TOTAL), 3, "change"),
      frameOf(lang, "0000 + 0000", t("Now 0 + 0. No carry rolls at all, yet the result is still only guaranteed at t = 9. The circuit can't know in advance that no carry is coming, so the clock must always leave time for the worst case.", "再算 0 + 0。一个进位都没有，但结果照样要到 t = 9 才算数。电路事先不知道会不会有进位，所以时钟必须永远给最慢的情况留够时间。"), v(0, 0, TOTAL), 3, "idle"),
      frameOf(lang, t("32 BITS", "32 位"), t("Every extra bit adds 2 gate delays. A 4-bit adder needs 9; a 32-bit one needs 65, far too slow for a fast clock. Real CPUs use carry-lookahead: they work out all the carries in parallel instead of waiting for them to roll.", "每多一位，就多 2 个门延迟。4 位要 9 个，32 位要 65 个，对快时钟来说太慢了。真正的 CPU 用「超前进位」：把所有进位同时算出来，而不是等它们一级一级滚过去。"), v(0, 0, TOTAL), 3, "done"),
    ];
  };

  return [
    oneColumn,
    { ...base, slug: "carry-ripples", title: t("The carry ripples", "进位一级级传"), question: t("Why can't the left column finish first?", "为什么左边那一列不能先算完？"), subject, build: rippleLesson },
    { ...base, slug: "why-its-slow", title: t("Why it's slow", "为什么慢"), question: t("How long does adding take, and why does it matter?", "做一次加法要多久？为什么这很要紧？"), subject, build: slow },
  ];
}

/** Free play: the inputs as set, then the ripple to the end; the console loops it. */
export function adderFree(lang: Lang, a: number, b: number, cin: Bit): Frame[] {
  const t = tr(lang);
  const r = ripple(a, b, cin);
  return [
    frameOf(lang, "t = 0", t(`${bits(a)} + ${bits(b)}${cin ? " + 1" : ""}: inputs set, the carry is on its way.`, `${bits(a)} + ${bits(b)}${cin ? " + 1" : ""}：输入已送到，进位正在路上。`), { a, b, cin, time: 0, focus: null }, null, "idle"),
    frameOf(lang, `t = ${r.total}`, t(`Settled at t = ${r.total}: ${bits(r.sum)}${r.cout ? " with a carry out" : ""}${r.v ? "; signed overflow" : ""}.`, `t = ${r.total} 时稳定：${bits(r.sum)}${r.cout ? "，向外进位 1" : ""}${r.v ? "；有符号溢出" : ""}。`), { a, b, cin, time: r.total, focus: null }, null, r.v ? "change" : "done"),
  ];
}
