/**
 * A toy memory hierarchy: a CPU, an L1 cache of 2 blocks, an L2 of 4 blocks and a DRAM of 8 blocks.
 * A block is 4 words. Memory holds two 16-word arrays, a (blocks 0-3) and b (blocks 4-7), so a
 * word address is 0-31 and its block is address >> 2.
 *
 * A load looks in L1 (4 cycles), then L2 (12 more), then DRAM (200 more). Wherever it finds the
 * block, a copy is brought into every level above it (L2 and L1), replacing the least recently used
 * block when a level is full. Both caches are fully associative here: where a block may go inside a
 * cache is module 09's question. The cycle counts are a rough real-world scale (L1 ~1 ns, DRAM
 * ~100 ns at a few GHz), shrunk to round numbers.
 */

export const BLOCK_WORDS = 4;
export const LEVELS = [
  { key: "l1", slots: 2, latency: 4 },
  { key: "l2", slots: 4, latency: 12 },
  { key: "dram", slots: 8, latency: 200 },
] as const;
export type LevelKey = (typeof LEVELS)[number]["key"];

/** The cost of a load found at level k: every level is checked on the way down. */
export const costAt = (k: number) => LEVELS.slice(0, k + 1).reduce((n, l) => n + l.latency, 0);

export const blockOf = (addr: number) => addr >> 2;
export const wordName = (addr: number) => `${addr < 16 ? "a" : "b"}[${addr % 16}]`;
export const blockName = (b: number) => `${b < 4 ? "a" : "b"}[${(b % 4) * 4}..${(b % 4) * 4 + 3}]`;

export interface Access {
  addr: number;
  block: number;
  /** level where the block was found: 0 L1, 1 L2, 2 DRAM */
  found: 0 | 1 | 2;
  cycles: number;
  /** slot contents (block numbers, null = empty) before and after, for L1 and L2 */
  before: { l1: (number | null)[]; l2: (number | null)[] };
  after: { l1: (number | null)[]; l2: (number | null)[] };
  /** the slot each cache filled, and the block it pushed out, if any */
  filled: { l1: number | null; l2: number | null };
  evicted: { l1: number | null; l2: number | null };
}

interface Cache { slots: (number | null)[]; used: number[] }
const cacheOf = (n: number): Cache => ({ slots: Array(n).fill(null), used: Array(n).fill(-1) });

function touch(c: Cache, block: number, now: number): { slot: number; evicted: number | null; hit: boolean } {
  const at = c.slots.indexOf(block);
  if (at !== -1) { c.used[at] = now; return { slot: at, evicted: null, hit: true }; }
  let slot = c.slots.indexOf(null);
  if (slot === -1) slot = c.used.indexOf(Math.min(...c.used));
  const evicted = c.slots[slot]!;
  c.slots[slot] = block;
  c.used[slot] = now;
  return { slot, evicted, hit: false };
}

export function simulate(trace: number[]): Access[] {
  const l1 = cacheOf(LEVELS[0].slots);
  const l2 = cacheOf(LEVELS[1].slots);
  return trace.map((addr, now) => {
    const block = blockOf(addr);
    const before = { l1: [...l1.slots], l2: [...l2.slots] };
    const inL1 = l1.slots.includes(block);
    const inL2 = l2.slots.includes(block);
    const found = inL1 ? 0 : inL2 ? 1 : 2;
    const filled = { l1: null as number | null, l2: null as number | null };
    const evicted = { l1: null as number | null, l2: null as number | null };
    if (found >= 1) {
      // L2 is touched on any access that reached it: it was used (a hit) or it gets a copy (a miss)
      const t2 = touch(l2, block, now);
      if (!t2.hit) { filled.l2 = t2.slot; evicted.l2 = t2.evicted; }
    }
    const t1 = touch(l1, block, now);
    if (!t1.hit) { filled.l1 = t1.slot; evicted.l1 = t1.evicted; }
    return { addr, block, found, cycles: costAt(found), before, after: { l1: [...l1.slots], l2: [...l2.slots] }, filled, evicted };
  });
}

/** Totals over the first n accesses. */
export function totals(acc: Access[], n = acc.length) {
  const done = acc.slice(0, n);
  const cycles = done.reduce((s, a) => s + a.cycles, 0);
  const count = [0, 0, 0];
  for (const a of done) count[a.found]!++;
  return { accesses: done.length, cycles, average: done.length ? cycles / done.length : 0, found: count, noCache: done.length * LEVELS[2].latency };
}
