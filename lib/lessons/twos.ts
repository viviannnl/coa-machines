import { WEIGHTS, bitText, bitsOf, signedOf, signedText, turn, unsignedOf, type Direction, type Turn } from "@/figures/twos-complement/model";
import type { Frame, Lang, Lesson, OdometerView, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);
const minus = (n: number) => (n < 0 ? `−${-n}` : `${n}`);

interface Shot {
  value: number;
  turn?: Turn | null;
  op: string;
  tone: Tone;
  note: string;
  line: number | null;
  /** emphasise the weight tabs of the 1 bits */
  weigh?: boolean;
  probe?: { label: string; tone: Tone };
}

function frameOf(t: T, s: Shot): Frame {
  const bits = bitsOf(s.value);
  const lamps = { c: s.turn?.carryOut ?? false, v: s.turn?.overflow ?? false };
  const wheels: Tone[] = bits.map(() => "idle");
  const tabs: Tone[] = bits.map((b, i) => (s.weigh === false ? "idle" : b ? (i === 0 ? "change" : "live") : "dim"));
  const terms = bits.map((b, i) => ({ text: `${minus(WEIGHTS[i]!)}·${b}`, tone: (b ? (i === 0 ? "change" : "live") : "dim") as Tone }));
  const signed = signedOf(s.value);
  const view: OdometerView = {
    kind: "odometer",
    value: s.value,
    turn: s.turn ?? null,
    lamps,
    wheels,
    tabs,
    sum: { terms, total: signedText(s.value), tone: lamps.v ? "change" : "done" },
  };
  const status = lamps.v
    ? { text: t("V lit · overflow: the signed answer is wrong", "V 灯亮 · 溢出：有符号结果错了"), tone: "change" as Tone }
    : lamps.c
      ? { text: t("C lit · carry out, but the signed answer is right", "C 灯亮 · 有进位输出，但有符号结果是对的"), tone: "done" as Tone }
      : { text: signed < 0 ? t("negative: the −8 wheel is up", "负数：−8 那个轮子是 1") : t("in range −8 … +7", "在 −8 … +7 范围内"), tone: "idle" as Tone };
  return {
    op: s.op,
    tone: s.tone,
    note: s.note,
    line: s.line,
    probe: s.probe,
    status,
    readouts: [
      { label: t("signed value", "有符号值"), value: signedText(s.value), tone: lamps.v ? "change" : "live", big: true },
      { label: t("bits", "位"), value: bitText(s.value), tone: "idle" },
      { label: t("unsigned", "无符号"), value: String(unsignedOf(s.value)), tone: "idle" },
      { label: "C", value: lamps.c ? "1" : "0", tone: lamps.c ? "done" : "dim" },
      { label: "V", value: lamps.v ? "1" : "0", tone: lamps.v ? "change" : "dim" },
    ],
    view,
  };
}

/** Crank once from `from`: the frame records the turn so the machine can play it. */
function crank(t: T, from: number, dir: Direction, note: string, line: number, extra: Partial<Shot> = {}): Frame {
  const k = turn(from, dir);
  const label = `${bitText(from)} ${dir > 0 ? "+" : "−"} 1  →  ${bitText(k.to)}`;
  return frameOf(t, {
    value: k.to,
    turn: k,
    op: dir > 0 ? "+1" : "−1",
    tone: k.overflow ? "change" : k.carryOut ? "done" : "live",
    note,
    line,
    probe: { label, tone: k.overflow ? "change" : "live" },
    ...extra,
  });
}

function reading(lang: Lang): Lesson {
  const t = tr(lang);
  const set = (value: number, note: string, line: number, tone: Tone = "live", op = t("SET", "设置")): Frame =>
    frameOf(t, { value, op, tone, note, line, weigh: true, probe: { label: `${t("set the wheels to", "把轮子拨到")} ${bitText(value)}`, tone: "live" } });
  return {
    slug: "reading-the-wheels",
    module: "twos-complement",
    title: t("Reading the wheels", "读懂四个轮子"),
    question: t("Four wheels that only show 0 or 1. How do they hold a negative number?", "四个只会显示 0 和 1 的轮子，怎么表示负数？"),
    subject: t("4-bit odometer · weights −8 4 2 1", "4 位里程表 · 权重 −8 4 2 1"),
    listingLabel: t("the rule", "规则"),
    listing: [
      "signed   = −8·b3 + 4·b2 + 2·b1 + 1·b0",
      "unsigned =  8·b3 + 4·b2 + 2·b1 + 1·b0",
      "b3 = 1  →  negative",
      "range: −8 … +7  (16 values)",
    ],
    build: () => [
      frameOf(t, {
        value: 0,
        op: t("READY", "就绪"),
        tone: "idle",
        line: null,
        weigh: false,
        note: t(
          "Four wheels, each showing 0 or 1. The tab under each wheel is its weight: −8, 4, 2 and 1. The leftmost wheel is the only one that counts against you.",
          "四个轮子，每个只显示 0 或 1。轮子下方的刻字是它的权重：−8、4、2、1。只有最左边那个轮子是“扣分”的。",
        ),
      }),
      set(0b0101, t("0101: the wheels worth 4 and 1 are up. 4 + 1 = +5. While the left wheel is 0, signed and unsigned agree.", "0101：权重 4 和 1 的轮子是 1。4 + 1 = +5。最左边是 0 的时候，有符号和无符号读出来一样。"), 0),
      set(0b0111, t("0111 is +7, the largest positive number four wheels can show. Every positive wheel is up; the −8 wheel is still 0.", "0111 是 +7，四个轮子能表示的最大正数：所有正权重的轮子都是 1，−8 那个还是 0。"), 3),
      set(0b1000, t("Now only the left wheel is up. Its weight is −8, not +8: read unsigned this is 8, read signed it is −8, the smallest number there is.", "现在只有最左边的轮子是 1。它的权重是 −8 而不是 +8：按无符号读是 8，按有符号读是 −8，也就是最小的数。"), 2, "change"),
      set(0b1101, t("1101: −8 + 4 + 1 = −3. Start from −8 and add the positive wheels back.", "1101：−8 + 4 + 1 = −3。先从 −8 出发，再把正权重的轮子加回来。"), 0),
      set(0b1111, t("1111: −8 + 4 + 2 + 1 = −1. All ones is −1 in two's complement, not 15.", "1111：−8 + 4 + 2 + 1 = −1。补码里全 1 是 −1，不是 15。"), 0),
      frameOf(t, {
        value: 0b1111,
        op: t("RULE", "结论"),
        tone: "done",
        line: 1,
        weigh: true,
        note: t(
          "The same four bits mean 15 unsigned or −1 signed. The hardware stores bits; only the weight you give the left wheel decides which number it is.",
          "同样四个位，按无符号读是 15，按有符号读是 −1。硬件只存位，最左边那个轮子按多少权重来算，决定了它是哪个数。",
        ),
      }),
    ],
  };
}

function counting(lang: Lang): Lesson {
  const t = tr(lang);
  return {
    slug: "counting-past-seven",
    module: "twos-complement",
    title: t("Counting past seven", "数过 7 会怎样"),
    question: t("Add 1 to the largest positive number. What comes out?", "最大的正数再加 1，会得到什么？"),
    subject: t("4-bit odometer · crank adds 1", "4 位里程表 · 摇一圈加 1"),
    listingLabel: t("adding one", "加 1 的过程"),
    listing: [
      "flip b0",
      "1 → 0 ?  carry left",
      "V = carry into b3 ≠ carry out of b3",
      "V = 1  →  signed result wrong",
    ],
    build: () => [
      frameOf(t, { value: 0b0101, op: t("READY", "就绪"), tone: "idle", line: null, note: t("The odometer shows 0101, which is +5. Each turn of the crank adds 1.", "里程表现在是 0101，也就是 +5。摇柄每转一圈加 1。") }),
      crank(t, 0b0101, 1, t("+1: the right wheel rolls from 1 to 0, so it carries into the next wheel, which rolls 0 to 1. 0110 = +6.", "+1：最右边的轮子从 1 滚到 0，于是向左进位，下一个轮子从 0 滚到 1。0110 = +6。"), 1),
      crank(t, 0b0110, 1, t("+1: the right wheel goes 0 to 1 and nothing carries. 0111 = +7, the top of the range.", "+1：最右边从 0 变 1，没有进位。0111 = +7，已经是范围的最大值。"), 0),
      crank(t, 0b0111, 1, t("+1: the carry ripples through every wheel, right to left, and finally flips the −8 wheel. 7 + 1 should be 8, but the wheels read −8. The V lamp lights.", "+1：进位从右往左一路传过所有轮子，最后把 −8 那个轮子翻成 1。7 + 1 本该是 8，轮子却显示 −8，V 灯亮了。"), 2),
      frameOf(t, {
        value: 0b1000,
        turn: turn(0b0111, 1),
        op: t("WHY", "为什么"),
        tone: "change",
        line: 3,
        note: t(
          "+8 needs five bits. A carry went into the −8 wheel but none came out of it, so V = 1 ≠ 0: the signed answer has wrapped around to the other end of the range.",
          "+8 需要 5 位才放得下。进位进了 −8 那个轮子，却没有从它出来，所以 V = 1 ≠ 0：有符号结果绕到了范围的另一头。",
        ),
      }),
      crank(t, 0b1000, -1, t("−1 from −8 wraps the other way: 1000 becomes 0111, +7. −8 − 1 = −9 doesn't fit either, so V lights again.", "从 −8 再减 1，会反方向绕回去：1000 变成 0111，也就是 +7。−8 − 1 = −9 也放不下，所以 V 灯又亮了。"), 3),
      frameOf(t, {
        value: 0b0111,
        op: t("RULE", "结论"),
        tone: "done",
        line: 2,
        note: t(
          "Four wheels hold −8 … +7. Step past either end and the wheels wrap to the other end. The V lamp is the machine telling you that happened.",
          "四个轮子只能表示 −8 … +7。越过任意一端，轮子就会绕到另一端。V 灯就是机器在告诉你：这件事发生了。",
        ),
      }),
    ],
  };
}

function carryVsOverflow(lang: Lang): Lesson {
  const t = tr(lang);
  return {
    slug: "carry-is-not-overflow",
    module: "twos-complement",
    title: t("Carry is not overflow", "进位不等于溢出"),
    question: t("The C lamp and the V lamp: which one says the signed answer is wrong?", "C 灯和 V 灯，哪一个说明有符号结果错了？"),
    subject: t("4-bit odometer · C and V lamps", "4 位里程表 · C 灯与 V 灯"),
    listingLabel: t("the two lamps", "两盏灯"),
    listing: [
      "C = carry out of b3",
      "V = carry into b3 ≠ carry out of b3",
      "unsigned wrong  ⇔  C = 1",
      "signed wrong    ⇔  V = 1",
    ],
    build: () => [
      frameOf(t, { value: 0b1110, op: t("READY", "就绪"), tone: "idle", line: null, note: t("1110 is −2 signed, or 14 unsigned. Two lamps sit beside the wheels: C for carry out, V for overflow.", "1110 按有符号是 −2，按无符号是 14。轮子旁边有两盏灯：C 是进位输出，V 是溢出。") }),
      crank(t, 0b1110, 1, t("+1: no carry anywhere. 1111 = −1 (or 15 unsigned). Both lamps stay dark.", "+1：哪里都没有进位。1111 = −1（无符号是 15）。两盏灯都不亮。"), 0),
      crank(t, 0b1111, 1, t("+1: every wheel rolls 1 → 0 and the carry falls out of the left end. C lights. V stays dark: the carry went into the −8 wheel and came out again.", "+1：每个轮子都从 1 滚到 0，进位从最左边掉了出去，C 灯亮。V 灯不亮：进位进了 −8 那个轮子，也从它出来了。"), 0),
      frameOf(t, {
        value: 0,
        turn: turn(0b1111, 1),
        op: t("CHECK", "检查"),
        tone: "done",
        line: 3,
        note: t(
          "Signed: −1 + 1 = 0, and the wheels say 0. Correct. Unsigned: 15 + 1 = 16, which doesn't fit, and C says so. A carry out is not a signed error.",
          "有符号：−1 + 1 = 0，轮子显示 0，正确。无符号：15 + 1 = 16，放不下，C 灯如实报告。有进位输出，不代表有符号结果错了。",
        ),
      }),
      frameOf(t, { value: 0b0111, op: t("SET", "设置"), tone: "live", line: null, weigh: true, probe: { label: `${t("set the wheels to", "把轮子拨到")} 0111`, tone: "live" }, note: t("Now the opposite case. Set the wheels to 0111, +7.", "再看反过来的情况。把轮子拨到 0111，也就是 +7。") }),
      crank(t, 0b0111, 1, t("+1: a carry goes into the −8 wheel, but nothing comes out of it. V lights and C stays dark: 1000 is a fine unsigned 8, but a wrong signed −8.", "+1：进位进了 −8 那个轮子，但没有出来。V 灯亮，C 灯不亮：1000 当作无符号 8 没问题，当作有符号 −8 就错了。"), 1),
      frameOf(t, {
        value: 0b1000,
        op: t("RULE", "结论"),
        tone: "done",
        line: 2,
        note: t(
          "One adder, two lamps. C watches the unsigned answer, V watches the signed one. The program decides which numbers it meant, so it decides which lamp to check.",
          "同一个加法器，两盏灯。C 管无符号结果，V 管有符号结果。程序知道自己用的是哪种数，所以由程序决定看哪一盏灯。",
        ),
      }),
    ],
  };
}

export const twosLessons = (lang: Lang): Lesson[] => [reading(lang), counting(lang), carryVsOverflow(lang)];
