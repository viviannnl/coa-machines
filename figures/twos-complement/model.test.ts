import { test } from "node:test";
import assert from "node:assert/strict";
import { bitText, flipBit, signedOf, turn, unsignedOf } from "./model.ts";

test("every pattern has the textbook signed value", () => {
  const table: Array<[string, number]> = [
    ["0000", 0], ["0001", 1], ["0111", 7], ["1000", -8], ["1001", -7], ["1110", -2], ["1111", -1],
  ];
  for (const [bits, signed] of table) assert.equal(signedOf(parseInt(bits, 2)), signed, bits);
});

test("unsigned and signed differ by 16 exactly when the sign bit is set", () => {
  for (let v = 0; v < 16; v++) assert.equal(unsignedOf(v) - signedOf(v), v >= 8 ? 16 : 0);
});

test("0111 + 1 wraps to 1000 and overflows, with no carry out", () => {
  const t = turn(0b0111, 1);
  assert.equal(bitText(t.to), "1000");
  assert.equal(t.overflow, true);
  assert.equal(t.carryOut, false);
  assert.deepEqual(t.flips, [true, true, true, true]);
});

test("1111 + 1 carries out but does not overflow (-1 + 1 = 0)", () => {
  const t = turn(0b1111, 1);
  assert.equal(bitText(t.to), "0000");
  assert.equal(t.carryOut, true);
  assert.equal(t.overflow, false);
});

test("1000 - 1 overflows to 0111 (-8 - 1 is not representable)", () => {
  const t = turn(0b1000, -1);
  assert.equal(bitText(t.to), "0111");
  assert.equal(t.overflow, true);
});

test("0101 + 1 only ripples through the trailing ones", () => {
  assert.deepEqual(turn(0b0101, 1).flips, [false, false, true, true]);
  assert.deepEqual(turn(0b0100, 1).flips, [false, false, false, true]);
});

test("overflow on +1 happens only at 0111, and on -1 only at 1000", () => {
  for (let v = 0; v < 16; v++) {
    assert.equal(turn(v, 1).overflow, v === 7, `+1 from ${v}`);
    assert.equal(turn(v, -1).overflow, v === 8, `-1 from ${v}`);
  }
});

test("flipping one wheel by hand changes only that bit", () => {
  assert.equal(bitText(flipBit(0b0000, 0)), "1000");
  assert.equal(bitText(flipBit(0b1010, 3)), "1011");
});
