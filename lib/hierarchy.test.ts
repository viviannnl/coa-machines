import { test } from "node:test";
import assert from "node:assert/strict";
import { blockName, costAt, simulate, totals } from "./hierarchy.ts";

test("costs add up level by level", () => {
  assert.deepEqual([0, 1, 2].map(costAt), [4, 16, 216]);
});

test("a miss goes all the way down, then the block is close by", () => {
  // a[5] a[5] a[6] a[9] a[13] a[5]
  const acc = simulate([5, 5, 6, 9, 13, 5]);
  assert.deepEqual(acc.map((a) => a.found), [2, 0, 0, 2, 2, 1]);
  assert.deepEqual(acc.map((a) => a.cycles), [216, 4, 4, 216, 216, 16]);
  // L1 holds 2 blocks: a[13]'s block pushes out the least recently used one, a[4..7]
  assert.equal(acc[4]!.evicted.l1, 1);
  assert.deepEqual(acc[4]!.after.l1, [3, 2]);
  // a[5] then comes back from L2 and pushes out a[8..11]
  assert.equal(acc[5]!.evicted.l1, 2);
  assert.deepEqual(acc[5]!.after.l1, [3, 1]);
  assert.deepEqual(acc[5]!.after.l2, [1, 2, 3, null]);
  assert.equal(totals(acc).cycles, 672);
});

test("walking an array: one miss per block, then hits", () => {
  const pass = Array.from({ length: 16 }, (_, i) => i);
  const acc = simulate([...pass, ...pass]);
  const first = totals(acc, 16);
  assert.equal(first.cycles, 4 * 216 + 12 * 4);
  assert.deepEqual(first.found, [12, 0, 4]);
  // second pass: every block is still in L2 (it holds 4), but L1 only kept the last two
  const second = totals(acc.slice(16));
  assert.deepEqual(second.found, [12, 4, 0]);
  assert.equal(second.cycles, 4 * 16 + 12 * 4);
});

test("block names", () => {
  assert.equal(blockName(1), "a[4..7]");
  assert.equal(blockName(6), "b[8..11]");
});
