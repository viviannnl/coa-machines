import { blockName, setsOf, simulate, split, totals, wordName, type Access, type Ways } from "../cache.ts";
import type { CacheView, Frame, Lang, Lesson, Readout, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);

export const mappingName = (ways: Ways, lang: Lang) =>
  ({ 1: tr(lang)("direct mapped", "直接映射"), 2: tr(lang)("2-way set associative", "2 路组相联"), 4: tr(lang)("fully associative", "全相联") })[ways];

/** "00 01 01": the address with a space between its fields */
export const fieldsText = (addr: number, ways: Ways) => {
  const b = split(addr, ways).bits;
  return [b.tag, b.index, b.offset].filter(Boolean).join(" ");
};

const missName = (a: Access, t: T) =>
  a.hit ? t("hit", "命中") : a.miss === "cold" ? t("miss · cold", "未命中 · 冷启动") : a.miss === "conflict" ? t("miss · conflict", "未命中 · 冲突") : t("miss · capacity", "未命中 · 容量");

function frameOf(lang: Lang, op: string, note: string, view: Omit<CacheView, "kind">, line: number | null = null, tone: Tone = "live"): Frame {
  const t = tr(lang);
  const acc = simulate(view.trace, view.ways);
  const cur = view.upto >= 0 ? acc[view.upto]! : null;
  const sum = totals(acc, view.upto + 1);
  const where = (a: Access) =>
    view.ways === 1 ? t(`line ${a.set}`, `第 ${a.set} 行`) : view.ways === 4 ? t("any line", "任意一行") : t(`set ${a.set}`, `第 ${a.set} 组`);
  const readouts: Readout[] = cur
    ? [
        { label: t("load", "读取"), value: `${wordName(cur.addr)} = ${fieldsText(cur.addr, view.ways)}` },
        { label: view.ways === 1 ? t("line", "行") : t("set", "组"), value: where(cur) },
        { label: t("result", "结果"), value: missName(cur, t), tone: cur.hit ? "done" : "change" },
        { label: t("hits", "命中"), value: `${sum.hits} / ${sum.accesses}` },
        { label: t("hit rate", "命中率"), value: `${Math.round(sum.rate * 100)}%`, tone: "done" },
        { label: t("mapping", "映射"), value: { 1: t("direct", "直接映射"), 2: t("2-way", "2 路组相联"), 4: t("fully assoc.", "全相联") }[view.ways] },
      ]
    : [
        { label: t("cache", "cache"), value: t("4 lines × 4 words", "4 行 × 4 个字") },
        { label: t("memory", "内存"), value: t("12 blocks (a, b, c)", "12 块（a、b、c）") },
        { label: t("address", "地址"), value: t("6 bits", "6 位") },
        { label: t("mapping", "映射"), value: { 1: t("direct", "直接映射"), 2: t("2-way", "2 路组相联"), 4: t("fully assoc.", "全相联") }[view.ways] },
      ];
  return {
    op,
    tone,
    note,
    line,
    readouts,
    status: cur
      ? {
          text: t(
            `${wordName(cur.addr)} → ${where(cur)} · ${cur.hit ? "hit" : `${cur.miss} miss`}${cur.evicted !== null ? `, ${blockName(cur.evicted)} out` : ""} · ${sum.hits} of ${sum.accesses} hit`,
            `${wordName(cur.addr)} → ${where(cur)} · ${cur.hit ? "命中" : "未命中"}${cur.evicted !== null ? `，挤出 ${blockName(cur.evicted)}` : ""} · ${sum.accesses} 次中命中 ${sum.hits} 次`,
          ),
          tone: cur.hit ? "done" : "change",
        }
      : { text: t("the cache is empty: every valid lamp is off", "cache 是空的：所有有效位的灯都灭着"), tone: "idle" },
    view: { kind: "cache", ...view },
  };
}

export function cacheLessons(lang: Lang): Lesson[] {
  const t = tr(lang);
  const mod = "cache";
  const subject = t("a 4-line cache (toy sizes)", "4 行的 cache（缩小版）");
  const v = (ways: Ways, trace: number[], upto: number, focus: CacheView["focus"] = null) => ({ ways, trace, upto, focus });

  const direct = (): Frame[] => {
    const trace = [5, 6, 13, 21, 5];
    const s = (w: Ways = 1) => v(w, trace, -1);
    return [
      frameOf(lang, t("READY", "准备"), t("Memory, on the left, holds 12 blocks of 4 words: arrays a, b and c, one row each. The cache in the middle has just 4 drawers, called lines, one block each. 12 blocks, 4 drawers: which drawer does a block go in?", "左边的内存有 12 块，每块 4 个字：数组 a、b、c 各占一排。中间的 cache 只有 4 个抽屉（叫「行」），每个放一块。12 块，4 个抽屉：一块该放进哪个抽屉？"), s(), null, "idle"),
      frameOf(lang, t("ADDRESS", "地址"), t("Every word has a 6-bit address. a[5] is word 5: 000101. The cache doesn't search all its drawers for it. It cuts the address into three pieces.", "每个字有一个 6 位的地址。a[5] 是第 5 个字：000101。cache 不会挨个抽屉去找，而是把地址切成三段。"), s(), 0),
      frameOf(lang, t("OFFSET", "偏移"), t("The last 2 bits, 01, are the offset: which of the block's 4 words we want. Two bits count 0 to 3.", "最后 2 位 01 是块内偏移：要的是这一块 4 个字里的哪一个。2 位正好数 0 到 3。"), v(1, trace, -1, "offset"), 0),
      frameOf(lang, t("INDEX", "索引"), t("The next 2 bits, 01, are the index: they pick the drawer. a[5] can only ever go in drawer 1. So can every block in memory's column 1: a[4..7], b[4..7] and c[4..7].", "再往前 2 位 01 是索引：它决定放哪个抽屉。a[5] 只能放进 1 号抽屉。内存第 1 列的每一块，a[4..7]、b[4..7]、c[4..7]，也都只能放这里。"), v(1, trace, -1, "index"), 0),
      frameOf(lang, t("TAG", "标记"), t("What's left, 00, is the tag. Three blocks share drawer 1, so the drawer keeps the tag of the one inside: 00 means a, 01 means b, 10 means c.", "剩下的 00 是标记（tag）。三块共用 1 号抽屉，所以抽屉要记下里面那块的标记：00 是 a，01 是 b，10 是 c。"), v(1, trace, -1, "tag"), 0),
      frameOf(lang, "a[5]", t("Load a[5]. Drawer 1 is empty, its valid lamp is off: a miss. The whole block a[4..7] is copied in from memory, with tag 00. A first-ever miss like this is a cold miss.", "读 a[5]。1 号抽屉是空的，有效位的灯灭着：未命中。整块 a[4..7] 从内存复制进来，记上标记 00。这种第一次读的未命中叫「冷启动未命中」。"), v(1, trace, 0), 0, "change"),
      frameOf(lang, "a[6]", t("a[6] = 00 01 10: index 01, drawer 1 again. Its tag 00 equals the drawer's tag 00: a hit. The offset 10 picks the third word.", "a[6] = 00 01 10：索引 01，还是 1 号抽屉。标记 00 和抽屉里的 00 相等：命中。偏移 10 取出第三个字。"), v(1, trace, 1), 1, "done"),
      frameOf(lang, "a[13]", t("a[13] = 00 11 01: index 11, drawer 3. Empty, so another cold miss.", "a[13] = 00 11 01：索引 11，3 号抽屉。空的，又是冷启动未命中。"), v(1, trace, 2), 2, "change"),
      frameOf(lang, "b[5]", t("b[5] = 01 01 01: drawer 1 again, but its tag 01 doesn't match 00. A miss. b[4..7] has nowhere else to go, so a[4..7] is thrown out.", "b[5] = 01 01 01：又是 1 号抽屉，可标记 01 和 00 对不上。未命中。b[4..7] 没别处可放，只好把 a[4..7] 扔出去。"), v(1, trace, 3), 3, "change"),
      frameOf(lang, "a[5]", t("a[5] again: drawer 1 now holds b's block, tag 01. A miss, while drawers 0 and 2 sit empty. A miss caused only by where blocks are allowed to go is a conflict miss.", "又读 a[5]：1 号抽屉现在装的是 b 的块，标记 01。未命中，而 0 号和 2 号抽屉还空着。只因为「块只能放在指定位置」而造成的未命中，叫「冲突未命中」。"), v(1, trace, 4), 4, "change"),
      frameOf(lang, t("DIRECT", "直接映射"), t("This is a direct-mapped cache: each block has exactly one drawer. Checking is cheap, one tag comparison per load. The price: blocks that share a drawer push each other out.", "这就是直接映射 cache：每块只有一个抽屉可去。查起来很便宜，每次只比较一个标记。代价是：共用抽屉的块会互相挤。"), v(1, trace, 4, "cache"), null, "done"),
    ];
  };

  const dot = [0, 16, 1, 17, 2, 18, 3, 19];
  const thrash = (): Frame[] => [
    frameOf(lang, t("READY", "准备"), t("A dot product, a[0]·b[0] + a[1]·b[1] + …, loads a[0], b[0], a[1], b[1] and so on. It only touches two blocks, and the cache has four drawers. Easy?", "点积 a[0]·b[0] + a[1]·b[1] + …，依次读 a[0]、b[0]、a[1]、b[1]……只用到两块，cache 有四个抽屉。很轻松？"), v(1, dot, -1), 0, "idle"),
    frameOf(lang, "a[0]", t("a[0] = 00 00 00: drawer 0. A cold miss; a[0..3] comes in.", "a[0] = 00 00 00：0 号抽屉。冷启动未命中，a[0..3] 搬进来。"), v(1, dot, 0), 1, "change"),
    frameOf(lang, "b[0]", t("b[0] = 01 00 00: drawer 0 too. b starts exactly 16 words after a, so b[i] and a[i] always have the same index bits. b[0..3] throws a[0..3] out.", "b[0] = 01 00 00：也是 0 号抽屉。b 正好在 a 后面 16 个字，所以 b[i] 和 a[i] 的索引位永远一样。b[0..3] 把 a[0..3] 扔了出去。"), v(1, dot, 1), 1, "change"),
    frameOf(lang, "a[1]", t("a[1] is in a[0..3], which was just thrown out: a conflict miss. a[0..3] comes back and throws out b[0..3].", "a[1] 在 a[0..3] 里，可它刚被扔掉：冲突未命中。a[0..3] 搬回来，又把 b[0..3] 扔掉。"), v(1, dot, 2), 1, "change"),
    frameOf(lang, "b[1]", t("b[1]: the same again, the other way round.", "b[1]：同样的事，反过来再来一次。"), v(1, dot, 3), 1, "change"),
    frameOf(lang, t("END", "结束"), t("All 8 loads miss, while drawers 1, 2 and 3 are never used. Two blocks taking turns to push each other out is called thrashing. The cache isn't too small; it's that both blocks want the same drawer.", "8 次读取全部未命中，而 1、2、3 号抽屉从头到尾没用过。两块轮流把对方挤出去，叫「颠簸」（thrashing）。不是 cache 太小，是两块都想要同一个抽屉。"), v(1, dot, 7), 1, "change"),
    frameOf(lang, t("FIXES", "怎么办"), t("Software can dodge it: start b 4 words later, and b[i] lands in drawer 1. Hardware's fix is to give each index more than one drawer. That's the next lesson.", "软件可以绕开：让 b 晚 4 个字开始，b[i] 就落到 1 号抽屉。硬件的办法，是让每个索引对应不止一个抽屉。这是下一课。"), v(1, dot, 7, "memory"), 2, "done"),
  ];

  const three = [0, 16, 32, 1, 17, 33, 2, 18, 34];
  const assoc = (): Frame[] => {
    const two = totals(simulate(three, 2));
    const four = totals(simulate(three, 4));
    return [
      frameOf(lang, t("2 WAYS", "2 路"), t("The same 4 drawers, regrouped as 2 sets of 2. The index is now 1 bit, which set, and the tag grows to 3 bits. A block may go in either drawer of its set.", "还是这 4 个抽屉，改成 2 组，每组 2 个。索引只剩 1 位，表示哪一组；标记变成 3 位。一块可以放进它那组的任意一个抽屉。"), v(2, dot, -1, "cache"), 0, "idle"),
      frameOf(lang, "a[0]", t("a[0] = 000 0 00: set 0. Both drawers are empty: a cold miss, and a[0..3] goes in the left one.", "a[0] = 000 0 00：第 0 组。两个抽屉都空：冷启动未命中，a[0..3] 放进左边那个。"), v(2, dot, 0), 0, "change"),
      frameOf(lang, "b[0]", t("b[0] = 010 0 00: set 0 again, but the set has a second drawer. b[0..3] moves in beside a[0..3]. Nobody is thrown out.", "b[0] = 010 0 00：又是第 0 组，但这组还有第二个抽屉。b[0..3] 住到 a[0..3] 旁边，谁也不用走。"), v(2, dot, 1), 0, "change"),
      frameOf(lang, "a[1]", t("a[1]: set 0. Both drawers' tags are compared at the same moment, one comparator each. 000 matches: a hit.", "a[1]：第 0 组。两个抽屉的标记同时比较，每个抽屉一个比较器。000 对上了：命中。"), v(2, dot, 2), 0, "done"),
      frameOf(lang, t("END", "结束"), t("Every load after that hits: 6 of 8, where direct mapped hit none. The price: twice the comparators, and a rule for whom to throw out when a set is full. Ours throws out the least recently used.", "之后每次都命中：8 次中 6 次，直接映射是 0 次。代价：比较器多了一倍，而且组满了要有规则决定扔谁。这里扔最久没用的（LRU）。"), v(2, dot, 7), 0, "done"),
      frameOf(lang, "c[0]", t("Now a third array: a[i] + b[i] + c[i]. c[0] lands in set 0 as well, which only has two drawers. Out goes a[0..3], the least recently used.", "再加一个数组：a[i] + b[i] + c[i]。c[0] 也落在第 0 组，可这组只有两个抽屉。最久没用的 a[0..3] 被扔掉。"), v(2, three, 2), 1, "change"),
      frameOf(lang, t("END", "结束"), t(`And it goes on: each block is thrown out just before it's needed again. ${two.hits} hits out of ${two.accesses}. Three arrays, two ways: the set thrashes.`, `就这样一直下去：每块都在快要再用时被扔掉。${two.accesses} 次中命中 ${two.hits} 次。三个数组，两路：这一组又颠簸了。`), v(2, three, 8), 1, "change"),
      frameOf(lang, t("4 WAYS", "4 路"), t(`Go all the way: one set of 4 drawers. No index at all; the tag is all 4 block bits. Any block may go in any drawer. Now a, b and c fit together: ${four.hits} of ${four.accesses} hit.`, `干脆走到头：一组 4 个抽屉。完全没有索引，标记就是全部 4 位块号。任何一块可以放进任何抽屉。这下 a、b、c 都放得下：${four.accesses} 次中命中 ${four.hits} 次。`), v(4, three, 8, "cache"), 2, "done"),
      frameOf(lang, t("COST", "代价"), t("Why not always do that? Every drawer needs its own comparator, all firing on every load. Fine for 4 lines, but a 32 KB L1 has 512. So real L1 caches are usually 8-way: few conflicts, and hardware you can afford.", "为什么不总这么做？每个抽屉都要一个比较器，每次读都要一起比。4 行没问题，可 32 KB 的 L1 有 512 行。所以真机器的 L1 一般是 8 路：冲突少，硬件也负担得起。"), v(4, three, 8), 3, "done"),
    ];
  };

  return [
    {
      module: mod, slug: "one-place-per-block", subject,
      title: t("Tag, index, offset", "标记、索引、偏移"),
      question: t("Which drawer does a block go in?", "一块数据该放进哪个抽屉？"),
      listingLabel: t("the loads", "这几次读取"),
      listing: ["load a[5]    ; 00 01 01", "load a[6]    ; 00 01 10", "load a[13]   ; 00 11 01", "load b[5]    ; 01 01 01", "load a[5]    ; 00 01 01"],
      build: direct,
    },
    {
      module: mod, slug: "conflict-misses", subject,
      title: t("Conflict misses", "冲突未命中"),
      question: t("How can a nearly empty cache miss every time?", "cache 几乎空着，为什么还次次未命中？"),
      listingLabel: t("the program", "程序"),
      listing: ["for i in 0..3:", "  sum += a[i] * b[i]", t("# b = a + 16 words: same index bits", "# b = a + 16 个字：索引位相同")],
      build: thrash,
    },
    {
      module: mod, slug: "set-associative", subject,
      title: t("Set associative", "组相联"),
      question: t("What if a block had more than one place to go?", "如果一块可以放进不止一个地方呢？"),
      listingLabel: t("the programs", "程序"),
      listing: [t("sum += a[i] * b[i]     ; 2 ways", "sum += a[i] * b[i]     ; 2 路"), t("sum += a[i] + b[i] + c[i]", "sum += a[i] + b[i] + c[i]"), t("the same, 4 ways (fully)", "同上，4 路（全相联）"), t("# real L1: 32 KB, 8 ways", "# 真机器 L1：32 KB，8 路")],
      build: assoc,
    },
  ];
}

/** Free play: any mapping, the loads so far, showing the last. */
export function cacheFree(lang: Lang, ways: Ways, trace: number[]): Frame[] {
  const t = tr(lang);
  const name = mappingName(ways, lang);
  if (!trace.length) return [frameOf(lang, t("FREE", "自由"), t(`Pick words to load, and switch the mapping. Now: ${name}. Try a[0], b[0], c[0], a[0] under each mapping.`, `挑字来读，也可以换映射方式。现在是：${name}。试试在每种映射下读 a[0]、b[0]、c[0]、a[0]。`), { ways, trace, upto: -1, focus: null }, null, "idle")];
  const acc = simulate(trace, ways);
  const cur = acc[acc.length - 1]!;
  const sum = totals(acc);
  const what = cur.hit ? t("a hit", "命中") : { cold: t("a cold miss", "冷启动未命中"), conflict: t("a conflict miss", "冲突未命中"), capacity: t("a capacity miss", "容量未命中") }[cur.miss!];
  const sets = setsOf(ways);
  return [frameOf(lang, wordName(cur.addr), t(`${wordName(cur.addr)} = ${fieldsText(cur.addr, ways)}: ${what}${cur.evicted !== null ? `, ${blockName(cur.evicted)} thrown out` : ""}. ${name}, ${sets} ${sets === 1 ? "set" : "sets"}: ${sum.hits} of ${sum.accesses} hit so far.`, `${wordName(cur.addr)} = ${fieldsText(cur.addr, ways)}：${what}${cur.evicted !== null ? `，扔掉 ${blockName(cur.evicted)}` : ""}。${name}，${sets} 组：目前 ${sum.accesses} 次中命中 ${sum.hits} 次。`), { ways, trace, upto: trace.length - 1, focus: null }, null, cur.hit ? "done" : "change")];
}

