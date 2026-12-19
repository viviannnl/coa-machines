import { test } from "node:test";
import assert from "node:assert/strict";
import { alu, diagram, lw, sequential, simulate, sw, type Instr } from "./pipeline.ts";

const REGS = { $s1: 16, $s2: 3, $s3: 2, $s4: 6, $s5: 12, $s6: 9, $t0: 0, $t1: 0, $t2: 0, $t3: 0 };
const MEM = { 16: 40, 20: 7 };

const independent = [alu("add", "$t0", "$s1", "$s2"), alu("sub", "$t1", "$s3", "$s4"), alu("and", "$t2", "$s5", "$s6"), alu("or", "$t3", "$s1", "$s6"), alu("add", "$s7", "$s2", "$s3")];
const dependent = [alu("add", "$t0", "$s1", "$s2"), alu("sub", "$t1", "$t0", "$s3"), alu("and", "$t2", "$t0", "$s4"), alu("or", "$t3", "$s5", "$s6")];
const loadUse = [lw("$t0", 0, "$s1"), alu("add", "$t1", "$t0", "$s2"), sw("$t1", 4, "$s1")];

const run = (p: Instr[], forwarding: boolean, detect = true) => simulate(p, REGS, { forwarding, detect }, MEM);
const last = (p: Instr[], forwarding: boolean) => run(p, forwarding).cycles.at(-1)!;

test("five independent instructions take 5 + 4 cycles, no stalls", () => {
  for (const fwd of [true, false]) {
    const end = last(independent, fwd);
    assert.equal(end.n, 9);
    assert.equal(end.stalls, 0);
  }
});

test("a neighbour dependence without forwarding costs two stalls", () => {
  const { cycles } = run(dependent, false);
  assert.equal(cycles.at(-1)!.stalls, 2);
  assert.equal(cycles.at(-1)!.n, 4 + 4 + 2);
  // the stalls are the sub waiting in ID for add's $t0
  const waits = cycles.filter((c) => c.hazard);
  assert.deepEqual(waits.map((c) => [c.hazard!.consumer, c.hazard!.producer, c.hazard!.reg]), [[1, 0, "$t0"], [1, 0, "$t0"]]);
});

test("the register file is written first, read second: no third stall", () => {
  const { cycles } = run(dependent, false);
  const both = cycles.find((c) => c.write?.reg === "$t0" && c.read?.i === 1)!;
  assert.ok(both, "sub reads $t0 in the cycle add writes it");
  assert.equal(both.hazard, null);
});

test("with forwarding the same program has no stalls: EX/MEM then MEM/WB", () => {
  const { cycles } = run(dependent, true);
  assert.equal(cycles.at(-1)!.stalls, 0);
  assert.equal(cycles.at(-1)!.n, 8);
  const fw = cycles.flatMap((c) => c.forwards.map((f) => [c.n, f.path, f.consumer, f.reg, f.value]));
  assert.deepEqual(fw, [[4, "EX/MEM", 1, "$t0", 19], [5, "MEM/WB", 2, "$t0", 19]]);
});

test("load-use waits one cycle even with forwarding, then takes MEM/WB", () => {
  const { cycles } = run(loadUse, true);
  assert.equal(cycles.at(-1)!.stalls, 1);
  const h = cycles.find((c) => c.hazard)!;
  assert.equal(h.hazard!.kind, "load-use");
  const fw = cycles.flatMap((c) => c.forwards.map((f) => [f.path, f.producer, f.consumer, f.reg, f.value]));
  assert.deepEqual(fw, [["MEM/WB", 0, 1, "$t0", 40], ["EX/MEM", 1, 2, "$t1", 43]]);
});

test("every schedule computes what running one at a time computes", () => {
  for (const p of [independent, dependent, loadUse]) {
    const want = sequential(p, REGS, MEM);
    for (const fwd of [true, false]) {
      const got = run(p, fwd);
      assert.deepEqual(got.regs, want.regs);
      assert.deepEqual(got.mem, want.mem);
    }
  }
});

test("without hazard detection or forwarding, sub reads a stale $t0", () => {
  const got = run(dependent, false, false);
  const want = sequential(dependent, REGS, MEM);
  assert.notEqual(got.regs.$t1, want.regs.$t1);
  assert.equal(got.regs.$t1, REGS.$t0 - REGS.$s3);
});

test("the pipeline diagram marks waiting stages", () => {
  const { cycles } = run(dependent, false);
  const rows = diagram(cycles, dependent.length);
  assert.deepEqual(rows[1]!.slice(1, 8), ["", "IF", "ID*", "ID*", "ID", "EX", "MEM"]);
});
