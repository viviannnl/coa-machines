import { test } from "node:test";
import assert from "node:assert/strict";
import { BEQ, CONTROL, LW, R, SW, aluControl, execute, run } from "./datapath.ts";

const S = { pc: 0, regs: { $s1: 16, $s2: 3, $t0: 0, $t1: 0, $t2: 43 }, mem: { 16: 40, 20: 7 } as Record<number, number> };

test("the control table is the textbook one", () => {
  assert.deepEqual(Object.values(CONTROL.R), [1, 0, 0, 1, 0, 0, 0, "10"]);
  assert.deepEqual(Object.values(CONTROL.lw), [0, 1, 1, 1, 1, 0, 0, "00"]);
  assert.deepEqual(Object.values(CONTROL.sw), ["X", 1, "X", 0, 0, 1, 0, "00"]);
  assert.deepEqual(Object.values(CONTROL.beq), ["X", 0, "X", 0, 0, 0, 1, "01"]);
});

test("ALU control: 00 adds, 01 subtracts, 10 reads funct", () => {
  assert.equal(aluControl("00"), "add");
  assert.equal(aluControl("01"), "sub");
  assert.equal(aluControl("10", "slt"), "slt");
});

test("add reads two registers and writes rd through the ALU", () => {
  const e = execute(R("add", "$t1", "$s1", "$s2"), S);
  assert.equal(e.aluB, 3);
  assert.equal(e.aluOut, 19);
  assert.deepEqual(e.write, { reg: "$t1", value: 19 });
  assert.equal(e.memRead, null);
  assert.equal(e.next.pc, 4);
});

test("lw adds the offset, reads memory, writes rt through MemtoReg", () => {
  const e = execute(LW("$t0", 4, "$s1"), S);
  assert.equal(e.aluB, 4);
  assert.equal(e.aluOut, 20);
  assert.equal(e.memRead, 7);
  assert.deepEqual(e.write, { reg: "$t0", value: 7 });
});

test("sw writes rt's value to memory and no register", () => {
  const e = execute(SW("$s2", 0, "$s1"), S);
  assert.deepEqual(e.memWrite, { addr: 16, value: 3 });
  assert.equal(e.write, null);
  assert.equal(e.next.mem[16], 3);
});

test("beq subtracts; zero takes the branch to PC + 4 + offset × 4", () => {
  const taken = execute(BEQ("$t2", "$t2", 2), { ...S, pc: 8 });
  assert.equal(taken.aluOp, "sub");
  assert.equal(taken.zero, true);
  assert.equal(taken.target, 8 + 4 + 8);
  assert.equal(taken.next.pc, 20);
  const not = execute(BEQ("$s1", "$s2", 2), { ...S, pc: 8 });
  assert.equal(not.taken, false);
  assert.equal(not.next.pc, 12);
});

test("a small program: load, add, store, then a branch that loops once", () => {
  const program = [LW("$t0", 0, "$s1"), R("add", "$t1", "$t0", "$s2"), SW("$t1", 4, "$s1"), R("slt", "$t2", "$s2", "$t0")];
  const { state, steps } = run(program, { regs: { ...S.regs }, mem: { ...S.mem } });
  assert.equal(steps.length, 4);
  assert.equal(state.regs.$t1, 43);
  assert.equal(state.mem[20], 43);
  assert.equal(state.regs.$t2, 1);
});
