import { blockName, simulate, totals, wordName } from "../hierarchy.ts";
import type { Frame, HierView, Lang, Lesson, Readout, Tone } from "../types";

type T = (en: string, zh: string) => string;
const tr = (lang: Lang): T => (en, zh) => (lang === "zh" ? zh : en);
const PLACE = { en: ["L1", "L2", "DRAM"], zh: ["L1", "L2", "DRAM"] };

function frameOf(lang: Lang, op: string, note: string, view: Omit<HierView, "kind">, line: number | null = null, tone: Tone = "live"): Frame {
  const t = tr(lang);
  const acc = simulate(view.trace);
  const cur = view.upto >= 0 ? acc[view.upto]! : null;
  const sum = totals(acc, view.upto + 1);
  const readouts: Readout[] = cur
    ? [
        { label: t("load", "读取"), value: `${wordName(cur.addr)} · ${blockName(cur.block)}` },
        { label: t("found in", "在哪找到"), value: PLACE[lang][cur.found]!, tone: cur.found === 0 ? "done" : cur.found === 2 ? "change" : "live" },
        { label: t("this load", "这次"), value: t(`${cur.cycles} cycles`, `${cur.cycles} 周期`) },
        { label: t("loads", "已读"), value: String(sum.accesses) },
        { label: t("total", "总计"), value: t(`${sum.cycles} cycles`, `${sum.cycles} 周期`) },
        { label: t("average (cycles)", "平均（周期）"), value: sum.average.toFixed(1), tone: "done" },
      ]
    : [
        { label: "L1", value: t("2 blocks · 4 cycles", "2 块 · 4 周期") },
        { label: "L2", value: t("4 blocks · +12", "4 块 · +12") },
        { label: "DRAM", value: t("8 blocks · +200", "8 块 · +200") },
        { label: t("block", "块"), value: t("4 words", "4 个字") },
      ];
  return {
    op,
    tone,
    note,
    line,
    readouts,
    status: cur
      ? { text: t(`${wordName(cur.addr)} from ${PLACE.en[cur.found]} · ${cur.cycles} cycles · average so far ${sum.average.toFixed(1)}`, `${wordName(cur.addr)} 来自 ${PLACE.zh[cur.found]} · ${cur.cycles} 周期 · 目前平均 ${sum.average.toFixed(1)}`), tone: cur.found === 2 ? "change" : "done" }
      : { text: t("nothing loaded yet: both caches are empty", "还没读过东西：两级 cache 都是空的"), tone: "idle" },
    view: { kind: "hierarchy", ...view },
  };
}

export function hierarchyLessons(lang: Lang): Lesson[] {
  const t = tr(lang);
  const mod = "hierarchy";
  const subject = t("memory hierarchy (toy sizes)", "存储层次（缩小版）");
  const v = (trace: number[], upto: number, focus: HierView["focus"] = null) => ({ trace, upto, focus });

  const ladder: Lesson = {
    module: mod,
    slug: "near-small-far-big",
    title: t("Near and small, far and big", "近的小，远的大"),
    question: t("Why does a computer have so many kinds of memory?", "为什么一台电脑要有好几种存储器？"),
    subject,
    listingLabel: t("a real machine, roughly", "真机器大概是这样"),
    listing: [
      t("registers  ~1 KB      < 1 cycle", "寄存器    约 1 KB     不到 1 周期"),
      t("L1         32–64 KB   ~4 cycles  (~1 ns)", "L1        32–64 KB   约 4 周期（约 1 ns）"),
      t("L2 / L3    1 MB–64 MB 12–50 cycles", "L2 / L3   1 MB–64 MB 12–50 周期"),
      t("DRAM       16–64 GB   ~100 ns    (~300 cycles)", "内存 DRAM 16–64 GB   约 100 ns（约 300 周期）"),
      t("SSD        1–4 TB     ~100 µs", "固态硬盘  1–4 TB     约 100 µs"),
    ],
    build: () => [
      frameOf(lang, t("READY", "准备"), t("The CPU sits on the right. Memory, where every number lives, is the big cabinet far on the left. In between are two caches, L1 and L2. Each drawer holds one block: 4 neighbouring words, like a[4..7].", "CPU 在最右边。所有数据真正住的地方，内存（DRAM），是最左边那个大柜子。中间是两级 cache：L1 和 L2。每个抽屉放一「块」：4 个挨着的字，比如 a[4..7]。"), v([], -1), null, "idle"),
      frameOf(lang, "L1", t("L1 is right next to the CPU: a load that finds its word here takes about 4 cycles. A real L1 holds 32–64 KB; our toy one holds just 2 blocks.", "L1 紧挨着 CPU：在这里找到数据，大约 4 个周期。真机器的 L1 有 32–64 KB，我们这个玩具只放得下 2 块。"), v([], -1, "l1"), 1),
      frameOf(lang, "L2", t("L2 is bigger and farther: 12 more cycles. Real chips also have an L3 of tens of MB at about 40 cycles; we leave it out to keep the bench short.", "L2 更大，也更远：再多 12 个周期。真芯片后面还有几十 MB 的 L3，大约 40 周期；这里省掉了，免得工作台太长。"), v([], -1, "l2"), 2),
      frameOf(lang, "DRAM", t("Main memory holds everything, gigabytes of it, but it is far: about 100 ns, which is 200–400 cycles. Our toy says +200.", "内存装得下一切，好几个 GB，但它很远：大约 100 ns，也就是 200–400 个周期。玩具里记作 +200。"), v([], -1, "dram"), 3, "change"),
      frameOf(lang, t("TO SCALE", "按比例"), t("Stretch time so one L1 load takes 1 second. Then a DRAM load takes about a minute and a half, and reading an SSD takes over a day.", "把时间放大，让 L1 读一次是 1 秒。那么读一次内存要一分半钟左右，读一次固态硬盘要一天多。"), v([], -1, "dram"), 4, "change"),
      frameOf(lang, t("WHY", "为什么"), t("Memory can't be big and fast at once: fast memory is costly and has to sit physically close to the CPU. So machines stack small fast levels in front of big slow ones, and try to keep what you're using close by.", "存储器没法又大又快：快的贵，而且必须贴着 CPU 放。所以机器在又大又慢的存储前面，叠上几层又小又快的，尽量把正在用的东西放在手边。"), v([], -1), null, "done"),
    ],
  };

  const missLesson = (): Frame[] => {
    const trace = [5, 5, 6, 9, 13, 5];
    const acc = simulate(trace);
    const total = totals(acc).cycles;
    return [
      frameOf(lang, t("READY", "准备"), t("Six loads: a[5], a[5], a[6], a[9], a[13], a[5]. Both caches start empty.", "六次读取：a[5]、a[5]、a[6]、a[9]、a[13]、a[5]。两级 cache 一开始都是空的。"), v(trace, -1), 0, "idle"),
      frameOf(lang, "a[5]", t("Not in L1, not in L2: a miss. The courier goes all the way to DRAM and back: 4 + 12 + 200 = 216 cycles. It brings the whole block a[4..7], and leaves a copy in L2 and in L1.", "L1 没有，L2 也没有：未命中（miss）。小车一路跑到 DRAM 再回来：4 + 12 + 200 = 216 个周期。它带回的是整块 a[4..7]，在 L2 和 L1 各留一份。"), v(trace, 0), 0, "change"),
      frameOf(lang, "a[5]", t("Load a[5] again: it's in L1 now, a hit. 4 cycles, 54 times faster. Reusing something soon is called temporal locality.", "再读一次 a[5]：这回 L1 里就有，命中（hit）。4 个周期，快了 54 倍。刚用过的东西很快又用，这叫「时间局部性」。"), v(trace, 1), 1, "done"),
      frameOf(lang, "a[6]", t("a[6] was never loaded, yet it's a hit too: it came along in the block a[4..7]. Using neighbours of what you just used is spatial locality.", "a[6] 从来没读过，却也命中了：它跟着 a[4..7] 这一块一起被搬来了。用刚用过的东西的邻居，这叫「空间局部性」。"), v(trace, 2), 2, "done"),
      frameOf(lang, "a[9]", t("a[9] is in a new block, a[8..11]: another trip to DRAM, 216 cycles. L1 now holds two blocks and is full.", "a[9] 在新的一块 a[8..11] 里：又跑一趟 DRAM，216 个周期。L1 现在放了两块，满了。"), v(trace, 3), 3, "change"),
      frameOf(lang, "a[13]", t("a[13] needs a third block, but L1 has only two drawers. It throws out the one used longest ago, a[4..7] (LRU: least recently used). L2 still has room, so it keeps a copy.", "a[13] 要第三块，可 L1 只有两个抽屉。它把最久没用的那块 a[4..7] 扔出去（LRU：最近最少使用）。L2 还有空位，所以那份副本还在。"), v(trace, 4), 3, "change"),
      frameOf(lang, "a[5]", t("a[5] again: gone from L1, but L2 still has it. The courier only goes as far as L2: 4 + 12 = 16 cycles, not 216. L1 makes room by pushing out a[8..11].", "又读 a[5]：L1 里没了，但 L2 还有。小车只跑到 L2：4 + 12 = 16 个周期，不是 216。L1 再把 a[8..11] 挤出去腾位置。"), v(trace, 5), 4, "done"),
      frameOf(lang, t("TOTAL", "合计"), t(`Six loads took ${total} cycles, ${(total / 6).toFixed(0)} on average. With no caches, each would cost 200: 1200 in all. The three misses cost almost everything.`, `六次读取一共 ${total} 个周期，平均 ${(total / 6).toFixed(0)}。要是没有 cache，每次都是 200，一共 1200。三次未命中几乎吃掉了全部时间。`), v(trace, 5), null, "done"),
    ];
  };

  const loopLesson = (): Frame[] => {
    const pass = Array.from({ length: 16 }, (_, i) => i);
    const trace = [...pass, ...pass];
    const acc = simulate(trace);
    const one = totals(acc, 16);
    const two = totals(acc.slice(16));
    return [
      frameOf(lang, t("READY", "准备"), t("A loop adds up a[0] to a[15], then does it again. Watch how often the courier has to go to DRAM.", "一个循环把 a[0] 到 a[15] 加起来，然后再加一遍。看小车要跑几趟 DRAM。"), v(trace, -1), 0, "idle"),
      frameOf(lang, "a[0]", t("a[0]: a miss, 216 cycles. But the block a[0..3] comes along.", "a[0]：未命中，216 个周期。但整块 a[0..3] 一起来了。"), v(trace, 0), 2, "change"),
      frameOf(lang, "a[1]", t("a[1]: a hit, 4 cycles.", "a[1]：命中，4 个周期。"), v(trace, 1), 2, "done"),
      frameOf(lang, "a[2]", t("a[2] and a[3] hit as well. One slow trip pays for four loads.", "a[2]、a[3] 也命中。跑一趟慢路，换来四次读取。"), v(trace, 2), 2, "done"),
      frameOf(lang, "a[3]", t("That's spatial locality at work: an array is laid out word after word, so a loop walks straight through each block.", "这就是空间局部性：数组在内存里一个挨一个，循环正好顺着每一块走过去。"), v(trace, 3), 2, "done"),
      frameOf(lang, "a[4]", t("a[4] starts the next block: one more miss.", "a[4] 是下一块的开头：再一次未命中。"), v(trace, 4), 2, "change"),
      frameOf(lang, t("PASS 1", "第一遍"), t(`The whole first pass: ${one.found[2]} misses and ${one.found[0]} hits, ${one.cycles} cycles, ${one.average.toFixed(0)} per load on average. Without caches: ${one.noCache}.`, `整个第一遍：${one.found[2]} 次未命中，${one.found[0]} 次命中，${one.cycles} 个周期，平均每次 ${one.average.toFixed(0)}。没有 cache 的话是 ${one.noCache}。`), v(trace, 15), 0, "done"),
      frameOf(lang, t("PASS 2", "第二遍"), t("Second pass, a[0] again. L1 only kept the last two blocks, but L2 holds all four: 16 cycles, no trip to DRAM.", "第二遍，又从 a[0] 开始。L1 只留下了最后两块，可 L2 四块全在：16 个周期，不用跑 DRAM。"), v(trace, 16), 2, "done"),
      frameOf(lang, t("AVERAGE", "平均"), t(`Second pass: ${two.cycles} cycles, ${two.average.toFixed(0)} per load. Average time = hit time + miss rate × miss cost. Caches work because programs reuse data and walk through it in order.`, `第二遍：${two.cycles} 个周期，平均每次 ${two.average.toFixed(0)}。平均访问时间 = 命中时间 + 未命中率 × 未命中代价。cache 之所以有用，是因为程序会重复用数据，而且常常按顺序走。`), v(trace, 31), 3, "done"),
    ];
  };

  return [
    ladder,
    {
      module: mod, slug: "a-miss-goes-down", subject,
      title: t("A miss goes all the way down", "一次未命中，一路往下"),
      question: t("What happens when the data isn't in the cache?", "数据不在 cache 里会怎样？"),
      listingLabel: t("the loads", "这几次读取"),
      listing: ["load a[5]", "load a[5]   ; " + t("again", "再读"), "load a[6]   ; " + t("its neighbour", "邻居"), "load a[9], a[13]", "load a[5]   ; " + t("after L1 forgot it", "L1 忘掉之后")],
      build: missLesson,
    },
    {
      module: mod, slug: "locality", subject,
      title: t("Locality", "局部性"),
      question: t("Why does a small cache help so much?", "那么小的 cache，为什么帮这么大的忙？"),
      listingLabel: t("the program", "程序"),
      listing: ["for pass in 1..2:", "  for i in 0..15:", "    sum += a[i]", t("# average = hit + miss rate × miss cost", "# 平均 = 命中时间 + 未命中率 × 代价")],
      build: loopLesson,
    },
  ];
}

/** Free play: the loads so far, showing the last. */
export function hierarchyFree(lang: Lang, trace: number[]): Frame[] {
  const t = tr(lang);
  if (!trace.length) return [frameOf(lang, t("FREE", "自由"), t("Pick a word to load. Try a[0], a[1], a[2] in a row, then jump around.", "挑一个字来读。先连着试 a[0]、a[1]、a[2]，再跳着读试试。"), { trace, upto: -1, focus: null }, null, "idle")];
  const acc = simulate(trace);
  const cur = acc[acc.length - 1]!;
  const where = [t("a hit in L1", "L1 命中"), t("from L2", "从 L2 拿到"), t("all the way from DRAM", "一路从 DRAM 拿来")][cur.found]!;
  return [frameOf(lang, wordName(cur.addr), t(`${wordName(cur.addr)}: ${where}, ${cur.cycles} cycles.`, `${wordName(cur.addr)}：${where}，${cur.cycles} 个周期。`), { trace, upto: trace.length - 1, focus: null }, null, cur.found === 2 ? "change" : "done")];
}
