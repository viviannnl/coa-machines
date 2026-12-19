import { test } from "node:test";
import assert from "node:assert/strict";
import { blockName, indexBits, simulate, split, tagBits, totals, wordName } from "./cache.ts";

test("the address splits into tag, index and offset", () => {
  assert.deepEqual([1, 2, 4].map((w) => [tagBits(w as 1), indexBits(w as 1)]), [[2, 2], [3, 1], [4, 0]]);
  // a[5] is word 5 = 00 01 01
  assert.deepEqual(split(5, 1).bits, { tag: "00", index: "01", offset: "01" });
  // b[5] is word 21 = 01 01 01: same index, different tag
  assert.deepEqual(split(21, 1).bits, { tag: "01", index: "01", offset: "01" });
  assert.deepEqual(split(21, 2).bits, { tag: "010", index: "1", offset: "01" });
  assert.deepEqual(split(21, 4).bits, { tag: "0101", index: "", offset: "01" });
  assert.equal(wordName(37), "c[5]");
  assert.equal(blockName(9), "c[4..7]");
});

test("direct mapped: one place per block", () => {
  // a[5] a[6] a[13] b[5] a[5]
  const acc = simulate([5, 6, 13, 21, 5], 1);
  assert.deepEqual(acc.map((a) => a.hit), [false, true, false, false, false]);
  assert.deepEqual(acc.map((a) => a.line), [1, 1, 3, 1, 1]);
  assert.deepEqual(acc.map((a) => a.miss), ["cold", null, "cold", "cold", "conflict"]);
  assert.equal(acc[3]!.evicted, 1);
  assert.deepEqual(acc[4]!.after, [null, 1, null, 3]);
});

test("a[i] and b[i] fight over one line in a direct-mapped cache", () => {
  const trace = [0, 16, 1, 17, 2, 18, 3, 19];
  const direct = totals(simulate(trace, 1));
  assert.equal(direct.hits, 0);
  assert.deepEqual(direct.kinds, { cold: 2, conflict: 6, capacity: 0 });
  const two = simulate(trace, 2);
  assert.equal(totals(two).hits, 6);
  assert.deepEqual(two.slice(0, 2).map((a) => a.line), [0, 1]);
});

test("three arrays beat 2 ways, not 4", () => {
  const trace = [0, 16, 32, 1, 17, 33, 2, 18, 34];
  assert.equal(totals(simulate(trace, 2)).hits, 0);
  assert.deepEqual(totals(simulate(trace, 2)).kinds, { cold: 3, conflict: 6, capacity: 0 });
  assert.equal(totals(simulate(trace, 4)).hits, 6);
});

test("five blocks in a loop overflow even a fully associative cache", () => {
  const blocks = [0, 4, 8, 12, 16];
  const acc = simulate([...blocks, ...blocks], 4);
  assert.deepEqual(totals(acc).kinds, { cold: 5, conflict: 0, capacity: 5 });
});
