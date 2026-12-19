import { test } from "node:test";
import assert from "node:assert/strict";
import { OPS, OP_INFO, alu, signed4 } from "./alu.ts";

const all = Array.from({ length: 16 }, (_, i) => i);

test("and, or, add, sub agree with arithmetic for every 4-bit pair", () => {
  for (const a of all) for (const b of all) {
    assert.equal(alu(a, b, "and").result, a & b);
    assert.equal(alu(a, b, "or").result, a | b);
    assert.equal(alu(a, b, "add").result, (a + b) & 15);
    assert.equal(alu(a, b, "sub").result, (a - b) & 15);
  }
});

test("slt is 1 exactly when a < b as signed numbers, overflow included", () => {
  for (const a of all) for (const b of all) {
    assert.equal(alu(a, b, "slt").result, signed4(a) < signed4(b) ? 1 : 0, `${a} < ${b}`);
  }
});

test("zero flag", () => {
  for (const a of all) for (const b of all) for (const op of OPS) {
    const r = alu(a, b, op);
    assert.equal(r.zero, r.result === 0 ? 1 : 0);
  }
  assert.equal(alu(5, 5, "sub").zero, 1);
});

test("subtract is add with B inverted and carry-in 1", () => {
  const r = alu(0b0110, 0b0010, "sub");
  assert.deepEqual(r.slices.map((s) => s.bb).reverse().join(""), "1101");
  assert.equal(r.slices[0]!.cin, 1);
  assert.equal(r.result, 0b0100);
  assert.equal(r.cout, 1);
});

test("control lines match the textbook", () => {
  assert.deepEqual(OPS.map((o) => OP_INFO[o].control), ["0000", "0001", "0010", "0110", "0111"]);
});
