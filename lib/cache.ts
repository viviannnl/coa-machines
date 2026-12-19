/**
 * A toy cache of 4 lines in front of a memory of 48 words: three 16-word arrays a (words 0-15),
 * b (16-31) and c (32-47). A block is 4 words, so memory holds 12 blocks and a word address is 6
 * bits: the low 2 bits are the offset inside the block, then come the index bits that pick a set,
 * and the rest is the tag that tells apart the blocks sharing that set.
 *
 * The same 4 lines can be grouped three ways:
 * - direct mapped (1 way): 4 sets of 1 line. index = 2 bits, tag = 2 bits.
 * - 2-way set associative: 2 sets of 2 lines. index = 1 bit, tag = 3 bits.
 * - fully associative (4 ways): 1 set of 4 lines. no index, tag = 4 bits.
 * Inside a set the least recently used line is replaced.
 *
 * Each miss is sorted into the textbook's three kinds: cold (the block was never loaded before),
 * conflict (a fully associative cache of the same size would have hit), capacity (even that misses).
 */

export const LINES = 4;
export const BLOCK_WORDS = 4;
export const ADDR_BITS = 6;
export const OFFSET_BITS = 2;
export const WORDS = 48;
export const BLOCKS = WORDS / BLOCK_WORDS;
export const ARRAYS = ["a", "b", "c"] as const;

export type Ways = 1 | 2 | 4;
export const WAYS: Ways[] = [1, 2, 4];

export const setsOf = (ways: Ways) => LINES / ways;
export const indexBits = (ways: Ways) => Math.log2(setsOf(ways));
export const tagBits = (ways: Ways) => ADDR_BITS - OFFSET_BITS - indexBits(ways);

export const blockOf = (addr: number) => addr >> OFFSET_BITS;
export const setOf = (block: number, ways: Ways) => block % setsOf(ways);
export const tagOf = (block: number, ways: Ways) => block >> indexBits(ways);

export const wordName = (addr: number) => `${ARRAYS[addr >> 4]}[${addr % 16}]`;
export const blockName = (b: number) => `${ARRAYS[b >> 2]}[${(b % 4) * 4}..${(b % 4) * 4 + 3}]`;
const bin = (v: number, n: number) => (n ? v.toString(2).padStart(n, "0") : "");

/** An address cut into its three fields, as bit strings and as numbers. */
export function split(addr: number, ways: Ways) {
  const block = blockOf(addr);
  const [t, i] = [tagBits(ways), indexBits(ways)];
  return {
    tag: tagOf(block, ways),
    index: setOf(block, ways),
    offset: addr % BLOCK_WORDS,
    bits: { tag: bin(tagOf(block, ways), t), index: bin(setOf(block, ways), i), offset: bin(addr % BLOCK_WORDS, OFFSET_BITS) },
  };
}

export const tagText = (block: number, ways: Ways) => bin(tagOf(block, ways), tagBits(ways));

export type MissKind = "cold" | "conflict" | "capacity";

export interface Access {
  addr: number;
  block: number;
  set: number;
  tag: number;
  offset: number;
  hit: boolean;
  /** null on a hit */
  miss: MissKind | null;
  /** the line used, numbered set by set: line = set × ways + way */
  line: number;
  /** the block pushed out, if a full set had to make room */
  evicted: number | null;
  /** line contents (block numbers, null = empty) before and after */
  before: (number | null)[];
  after: (number | null)[];
}

export function simulate(trace: number[], ways: Ways): Access[] {
  const lines: (number | null)[] = Array(LINES).fill(null);
  const used: number[] = Array(LINES).fill(-1);
  // the fully associative cache of the same size, run alongside to tell conflict from capacity
  const full: number[] = [];
  const seen = new Set<number>();
  return trace.map((addr, now) => {
    const block = blockOf(addr);
    const set = setOf(block, ways);
    const before = [...lines];
    const first = set * ways;
    const ids = Array.from({ length: ways }, (_, w) => first + w);
    let line = ids.find((l) => lines[l] === block) ?? -1;
    const hit = line !== -1;
    let evicted: number | null = null;
    if (!hit) {
      line = ids.find((l) => lines[l] === null) ?? ids.reduce((a, b) => (used[b]! < used[a]! ? b : a));
      evicted = lines[line] ?? null;
      lines[line] = block;
    }
    used[line] = now;

    const fullHit = full.includes(block);
    if (fullHit) full.splice(full.indexOf(block), 1);
    else if (full.length === LINES) full.shift();
    full.push(block);
    const miss: MissKind | null = hit ? null : !seen.has(block) ? "cold" : fullHit ? "conflict" : "capacity";
    seen.add(block);

    return { addr, block, set, tag: tagOf(block, ways), offset: addr % BLOCK_WORDS, hit, miss, line, evicted, before, after: [...lines] };
  });
}

/** Hits and misses over the first n accesses. */
export function totals(acc: Access[], n = acc.length) {
  const done = acc.slice(0, n);
  const hits = done.filter((a) => a.hit).length;
  const kinds = { cold: 0, conflict: 0, capacity: 0 };
  for (const a of done) if (a.miss) kinds[a.miss]++;
  return { accesses: done.length, hits, misses: done.length - hits, kinds, rate: done.length ? hits / done.length : 0 };
}
