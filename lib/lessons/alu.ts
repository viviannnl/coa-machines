import { OP_INFO, alu, signed4, type AluOp } from "../alu.ts";
import type { AluView, Frame, Lang, Lesson, Readout, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);
const bits = (v: number) => v.toString(2).padStart(4, "0");
const num = (v: number) => `${bits(v)} (${v}${v & 8 ? ` / ${signed4(v)}` : ""})`;

function frameOf(lang: Lang, op: string, note: string, view: Omit<AluView, "kind">, line: number | null = null, tone: Tone = "live"): Frame {
  const t = tr(lang);
  const r = alu(view.a, view.b, view.op);
  const info = OP_INFO[view.op];
  const readouts: Readout[] = [
    { label: "A", value: num(view.a) },
    { label: "B", value: num(view.b) },
    { label: t("op", "操作"), value: view.op },
    { label: t("control", "控制线"), value: info.control },
    { label: t("result", "结果"), value: num(r.result), tone: "done" },
    { label: "Zero", value: String(r.zero), tone: r.zero ? "done" : undefined },
  ];
  const expr = view.op === "slt" ? `${bits(view.a)} < ${bits(view.b)} ?` : `${bits(view.a)} ${info.symbol} ${bits(view.b)}`;
  return {
    op,
    tone,
    note,
    line,
    readouts,
    status: { text: `${expr} = ${bits(r.result)}${r.zero ? " · Zero" : ""}`, tone: r.zero ? "done" : "live" },
    view: { kind: "alu", ...view },
  };
}

export function aluLessons(lang: Lang): Lesson[] {
  const t = tr(lang);
  const listing = [
    t("every slice works out &, |, + and < at once", "每一位同时算出 &、|、+、<"),
    t("the operation only picks one window", "操作只负责挑其中一个窗口"),
    t("sub = A + (NOT B) + 1", "减法 = A + (B 取反) + 1"),
    t("Zero = all four result bits are 0", "Zero = 四位结果全是 0"),
    t("slt = the sign of A − B, moved to bit 0", "slt = A − B 的符号，搬到第 0 位"),
  ];
  const base = { listingLabel: t("the ALU in five lines", "五行说清 ALU"), listing, module: "alu" };
  const subject = t("4-bit ALU", "4 位 ALU");
  const v = (a: number, b: number, op: AluOp, focus: number | null = null) => ({ a, b, op, focus });

  const manyJobs = (): Frame[] => {
    const [a, b] = [0b0101, 0b0011];
    return [
      frameOf(lang, t("READY", "准备"), t("Four slices, one per bit, bit 0 on the right. A = 0101 and B = 0011 are set on the pegs. Each slice has four windows on its front: & (AND), | (OR), + (the adder's sum) and < (Less).", "四个切片，一位一个，第 0 位在最右边。A = 0101、B = 0011 已经插在小柱上。每个切片正面有四个小窗：&（与）、|（或）、+（加法器的和）、<（小于）。"), v(a, b, "and"), 0, "idle"),
      frameOf(lang, "AND", t("Look at all four windows: every slice has already worked out every answer at the same time. The selector rod frames the & window on every slice, so the ALU puts out 0101 AND 0011 = 0001.", "看四个小窗：每个切片已经把所有答案同时算好了。选择杆把每个切片的 & 窗框住，于是 ALU 输出 0101 AND 0011 = 0001。"), v(a, b, "and"), 0),
      frameOf(lang, "OR", t("Change the operation to OR. Nothing is recalculated: the rod just slides one window over on all four slices at once. 0101 OR 0011 = 0111.", "把操作换成 OR。什么都没有重新算：选择杆只是在四个切片上同时往右滑一格。0101 OR 0011 = 0111。"), v(a, b, "or"), 1),
      frameOf(lang, "ADD", t("ADD: the rod frames the + windows. Those are the four full adders from module 02, with their carries crossing the bridges. 0101 + 0011 = 1000 (5 + 3 = 8).", "ADD：选择杆框住 + 窗。这就是模块 02 里的四个全加器，进位从小桥上传过去。0101 + 0011 = 1000（5 + 3 = 8）。"), v(a, b, "add"), 1),
      frameOf(lang, t("ONE BOX", "一个盒子"), t("So an ALU is not one machine per operation. It is one set of slices that compute everything in parallel, plus a selector. The control lines (0000, 0001, 0010…) only move the selector.", "所以 ALU 不是每种操作一台机器，而是一组同时把所有答案算出来的切片，再加一个选择器。控制线（0000、0001、0010……）只管拨这个选择器。"), v(a, b, "add"), 1, "done"),
    ];
  };

  const subtract = (): Frame[] => {
    const [a, b] = [0b0110, 0b0010];
    return [
      frameOf(lang, "6 + 2", t("A = 0110 (6), B = 0010 (2). With ADD the + windows read 1000: 6 + 2 = 8. Now we want 6 − 2, and there is no subtractor in the box.", "A = 0110（6），B = 0010（2）。用 ADD，+ 窗显示 1000：6 + 2 = 8。现在想算 6 − 2，可盒子里没有减法器。"), v(a, b, "add"), 2, "idle"),
      frameOf(lang, t("B INVERT", "B 取反"), t("SUB throws the B INVERT knob forward. Every B passes through an inverter first, so the slices see 1101 instead of 0010. The same knob also drops a 1 onto the first carry bridge.", "SUB 把右边的 B INV 旋钮推上去。每个 B 先过一个反相器，切片看到的不再是 0010，而是 1101。同一个旋钮还往第一座进位桥上放了一个 1。"), v(a, b, "sub"), 2, "change"),
      frameOf(lang, "6 − 2", t("So the adder computes 0110 + 1101 + 1 = 0100: that is 4. NOT B + 1 is exactly −B in two's complement (module 01), so A + (−B) = A − B. The carry out of the top is ignored.", "于是加法器算的是 0110 + 1101 + 1 = 0100，也就是 4。B 取反再加 1，正好是补码里的 −B（模块 01），所以 A + (−B) = A − B。最高位冒出的进位直接丢掉。"), v(a, b, "sub"), 2, "done"),
      frameOf(lang, "2 − 6", t("It works for negative answers too: 0010 − 0110 = 1100, which reads −4 as a signed number. One adder, one knob, and the ALU can subtract.", "答案是负数也照样对：0010 − 0110 = 1100，按有符号读就是 −4。一个加法器加一个旋钮，ALU 就会做减法了。"), v(b, a, "sub"), 2, "done"),
    ];
  };

  const zeroLess = (): Frame[] => [
    frameOf(lang, "5 − 5", t("Subtract a number from itself: 0101 − 0101 = 0000. All four result bits are 0, so the ZERO lamp on the left lights.", "一个数减它自己：0101 − 0101 = 0000。四位结果全是 0，左边的 ZERO 灯亮了。"), v(0b0101, 0b0101, "sub"), 3, "done"),
    frameOf(lang, "beq", t("That lamp is how beq works (module 05): the datapath tells the ALU to subtract the two registers, and if Zero is 1 they were equal, so the branch is taken.", "beq 就靠这盏灯（模块 05）：数据通路让 ALU 把两个寄存器相减，Zero 是 1 就说明它们相等，于是跳转。"), v(0b0101, 0b0101, "sub"), 3, "done"),
    frameOf(lang, "3 < 5 ?", t("slt asks: is A < B? It subtracts like SUB (the knob is thrown), then looks only at the sign of A − B. 0011 − 0101 is negative, so the sign is 1.", "slt 问的是：A < B 吗？它先像 SUB 一样相减（旋钮推上去），然后只看 A − B 的符号。0011 − 0101 是负数，所以符号是 1。"), v(0b0011, 0b0101, "slt"), 4, "change"),
    frameOf(lang, t("LESS", "LESS 回送"), t("The rod frames the < windows. The sign bit rides the Less rail from slice 3 back to slice 0; every other slice's < is wired to 0. The answer: 0001, yes, 3 < 5.", "选择杆框住 < 窗。符号位顺着后面的 Less 导轨，从第 3 位送回第 0 位；其余几位的 < 都接死成 0。答案：0001，是的，3 < 5。"), v(0b0011, 0b0101, "slt"), 4, "done"),
    frameOf(lang, "5 < 3 ?", t("Swap them: 0101 − 0011 is positive, the sign is 0, so slt gives 0000 (and Zero lights). The ALU's whole job is these five operations on one bench.", "反过来：0101 − 0011 是正数，符号是 0，slt 给出 0000（Zero 灯也亮了）。ALU 的全部活，就是这一张工作台上的这五种操作。"), v(0b0101, 0b0011, "slt"), 4, "done"),
  ];

  return [
    { ...base, slug: "one-box-many-jobs", title: t("One box, many jobs", "一个盒子，几种活"), question: t("How does one circuit do AND, OR and ADD?", "一个电路怎么既能与、又能或、还能加？"), subject, build: manyJobs },
    { ...base, slug: "subtract-by-adding", title: t("Subtract by adding", "用加法做减法"), question: t("There is no subtractor inside. How does the ALU subtract?", "ALU 里没有减法器，它怎么做减法？"), subject, build: subtract },
    { ...base, slug: "zero-and-less", title: t("Zero and slt", "Zero 和 slt"), question: t("How does the CPU compare two numbers?", "CPU 是怎么比较两个数的？"), subject, build: zeroLess },
  ];
}

/** Free play: one frame for the inputs and operation as set. */
export function aluFree(lang: Lang, a: number, b: number, op: AluOp): Frame[] {
  const t = tr(lang);
  const r = alu(a, b, op);
  const info = OP_INFO[op];
  const sentence = op === "slt"
    ? t(`slt: is ${signed4(a)} < ${signed4(b)}? ${r.result ? "Yes" : "No"}, so the result is ${bits(r.result)}.`, `slt：${signed4(a)} < ${signed4(b)} 吗？${r.result ? "是" : "不是"}，所以结果是 ${bits(r.result)}。`)
    : t(`${bits(a)} ${info.symbol} ${bits(b)} = ${bits(r.result)}${r.zero ? "; Zero lights" : ""}.`, `${bits(a)} ${info.symbol} ${bits(b)} = ${bits(r.result)}${r.zero ? "；Zero 灯亮" : ""}。`);
  return [frameOf(lang, op.toUpperCase(), sentence, { a, b, op, focus: null }, null, r.zero ? "done" : "live")];
}
