import { test } from "node:test";
import assert from "node:assert/strict";
import { fullAdd, ripple, settleTime, type Bit } from "./adder.ts";

test("full adder truth table", () => {
  for (const a of [0, 1] as Bit[]) for (const b of [0, 1] as Bit[]) for (const c of [0, 1] as Bit[]) {
    const { s, cout } = fullAdd(a, b, c);
    assert.equal(s + 2 * cout, a + b + c);
  }
});

test("ripple adds every pair of 4-bit numbers, with carry out", () => {
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) for (const c of [0, 1] as Bit[]) {
    const r = ripple(a, b, c);
    assert.equal(r.sum + 16 * r.cout, a + b + c);
  }
});

test("signed overflow matches two's complement", () => {
  const signed = (v: number) => (v >= 8 ? v - 16 : v);
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
    const r = ripple(a, b, 0);
    const exact = signed(a) + signed(b);
    assert.equal(r.v === 1, exact > 7 || exact < -8);
  }
  assert.equal(ripple(0b0111, 0b0001, 0).v, 1);
});

test("timing: carry gains 2 gate delays per column, 4 bits settle in 9", () => {
  const r = ripple(0b0111, 0b0001, 0);
  assert.deepEqual(r.cols.map((c) => c.cinAt), [0, 3, 5, 7]);
  assert.deepEqual(r.cols.map((c) => c.sumAt), [2, 4, 6, 8]);
  assert.equal(r.total, 9);
  assert.equal(settleTime(4), 9);
  assert.equal(settleTime(32), 65);
  assert.equal(ripple(0, 0, 0, 32).total, 65);
});
