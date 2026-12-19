/**
 * A classic MIPS five-stage pipeline (IF, ID, EX, MEM, WB), simulated one clock at a time.
 *
 * Conventions (CONVENTIONS.md):
 * - The register file is written in the first half of a cycle and read in the second half,
 *   so an instruction in ID reads a value that WB writes in the same cycle.
 * - Forwarding on: an ALU result is forwarded from the EX/MEM register, a loaded value from
 *   MEM/WB. A use right after a load still waits one cycle (load-use).
 * - Forwarding off: an instruction waits in ID until its producer reaches WB
 *   (2 stalls for a neighbour, 1 for distance two).
 *
 * The simulator carries real values through the latches, so the tests can prove that every
 * schedule it produces computes the same registers as running the program one at a time.
 */

export const STAGES = ["IF", "ID", "EX", "MEM", "WB"] as const;
export type StageName = (typeof STAGES)[number];
export const LATCHES = ["IF/ID", "ID/EX", "EX/MEM", "MEM/WB"] as const;

export type Op = "add" | "sub" | "and" | "or" | "lw" | "sw";

export interface Instr {
  op: Op;
  /** register written, if any */
  dest: string | null;
  /** registers read, in operand order (for sw: base, then the value stored) */
  srcs: string[];
  /** byte offset (lw / sw) */
  offset: number;
  text: string;
}

export const alu = (op: "add" | "sub" | "and" | "or", rd: string, rs: string, rt: string): Instr => ({ op, dest: rd, srcs: [rs, rt], offset: 0, text: `${op} ${rd}, ${rs}, ${rt}` });
export const lw = (rt: string, offset: number, base: string): Instr => ({ op: "lw", dest: rt, srcs: [base], offset, text: `lw ${rt}, ${offset}(${base})` });
export const sw = (rt: string, offset: number, base: string): Instr => ({ op: "sw", dest: null, srcs: [base, rt], offset, text: `sw ${rt}, ${offset}(${base})` });

/** What sits in one stage: an instruction (by index), an empty tray (a bubble), or nothing yet. */
export type Slot = { kind: "instr"; i: number } | { kind: "bubble"; id: number } | null;

export type Path = "EX/MEM" | "MEM/WB";

export interface Forward {
  path: Path;
  reg: string;
  producer: number;
  consumer: number;
  value: number;
}

export interface Hazard {
  consumer: number;
  producer: number;
  reg: string;
  /** "load-use" with forwarding, "raw" without */
  kind: "load-use" | "raw";
}

export interface Cycle {
  /** 1-based clock count; cycle 0 is the empty line before the first tick */
  n: number;
  stages: Slot[];
  /** the instruction in ID must wait this cycle (it stays in ID, a bubble enters EX next) */
  hazard: Hazard | null;
  forwards: Forward[];
  /** WB writing the register file this cycle */
  write: { i: number; reg: string; value: number } | null;
  /** ID reading the register file this cycle */
  read: { i: number; regs: string[] } | null;
  /** instructions finished, counting this cycle's WB */
  retired: number;
  stalls: number;
  regs: Record<string, number>;
}

export interface Options {
  forwarding: boolean;
  /** turn the hazard detector off to show what goes wrong (values are then stale) */
  detect?: boolean;
}

export const writes = (x: Instr) => x.dest !== null && x.dest !== "$zero";

function apply(op: Op, a: number, b: number) {
  switch (op) {
    case "add": return a + b;
    case "sub": return a - b;
    case "and": return a & b;
    case "or": return a | b;
    default: return a + b;
  }
}

/** Run the program one instruction at a time: the answer every schedule must reach. */
export function sequential(program: Instr[], regs: Record<string, number>, mem: Record<number, number> = {}) {
  const r = { ...regs };
  const m = { ...mem };
  for (const x of program) {
    const v = x.srcs.map((s) => r[s] ?? 0);
    if (x.op === "lw") r[x.dest!] = m[v[0]! + x.offset] ?? 0;
    else if (x.op === "sw") m[v[0]! + x.offset] = v[1]!;
    else if (writes(x)) r[x.dest!] = apply(x.op, v[0]!, v[1]!);
  }
  return { regs: r, mem: m };
}

interface Carry {
  /** operand values as read in ID (and possibly replaced by forwarding in EX) */
  operands: number[];
  /** ALU output / address */
  result: number;
  /** what WB writes */
  value: number;
}

export function simulate(program: Instr[], initial: Record<string, number>, options: Options, mem0: Record<number, number> = {}) {
  const detect = options.detect ?? true;
  const regs = { ...initial };
  const mem = { ...mem0 };
  const carry = new Map<number, Carry>();
  const cycles: Cycle[] = [];
  let stages: Slot[] = [null, null, null, null, null];
  let next = 0;
  let bubbles = 0;
  let retired = 0;
  let stalls = 0;
  const instrAt = (slot: Slot) => (slot && slot.kind === "instr" ? slot.i : null);

  cycles.push({ n: 0, stages, hazard: null, forwards: [], write: null, read: null, retired: 0, stalls: 0, regs: { ...regs } });

  for (let n = 1; n < 200; n++) {
    // the clock edge: decide from the previous cycle whether ID had to wait
    const prev = cycles[cycles.length - 1]!;
    const held = prev.hazard !== null;
    stages = held
      ? [stages[0]!, stages[1]!, { kind: "bubble", id: bubbles++ }, stages[2]!, stages[3]!]
      : [next < program.length ? { kind: "instr", i: next++ } : null, stages[0]!, stages[1]!, stages[2]!, stages[3]!];
    if (held) stalls++;

    // WB, first half: write the register file
    let write: Cycle["write"] = null;
    const wb = instrAt(stages[4]!);
    if (wb !== null) {
      const x = program[wb]!;
      if (writes(x)) {
        regs[x.dest!] = carry.get(wb)!.value;
        write = { i: wb, reg: x.dest!, value: regs[x.dest!]! };
      }
      retired++;
    }

    // MEM
    const me = instrAt(stages[3]!);
    if (me !== null) {
      const x = program[me]!;
      const c = carry.get(me)!;
      if (x.op === "lw") c.value = mem[c.result] ?? 0;
      else if (x.op === "sw") mem[c.result] = c.operands[1]!;
      else c.value = c.result;
    }

    // EX: operands from ID, replaced by a forwarded value where the result is still on its way
    const forwards: Forward[] = [];
    const ex = instrAt(stages[2]!);
    if (ex !== null) {
      const x = program[ex]!;
      const c = carry.get(ex)!;
      x.srcs.forEach((reg, k) => {
        if (!options.forwarding || reg === "$zero") return;
        const m = instrAt(stages[3]!);
        const w = instrAt(stages[4]!);
        if (m !== null && program[m]!.dest === reg && program[m]!.op !== "lw") {
          c.operands[k] = carry.get(m)!.result;
          forwards.push({ path: "EX/MEM", reg, producer: m, consumer: ex, value: c.operands[k]! });
        } else if (w !== null && program[w]!.dest === reg) {
          c.operands[k] = carry.get(w)!.value;
          forwards.push({ path: "MEM/WB", reg, producer: w, consumer: ex, value: c.operands[k]! });
        }
      });
      c.result = x.op === "lw" || x.op === "sw" ? c.operands[0]! + x.offset : apply(x.op, c.operands[0]!, c.operands[1]!);
    }

    // ID, second half: read the register file (again, if it is waiting)
    let read: Cycle["read"] = null;
    const id = instrAt(stages[1]!);
    if (id !== null) {
      const x = program[id]!;
      carry.set(id, { operands: x.srcs.map((s) => regs[s] ?? 0), result: 0, value: 0 });
      read = { i: id, regs: x.srcs };
    }

    // hazard detection, in ID: must it wait for a value not yet anywhere it can be fetched?
    let hazard: Hazard | null = null;
    if (id !== null && detect) {
      const x = program[id]!;
      const ahead = options.forwarding ? [2] : [2, 3];
      for (const at of ahead) {
        const p = instrAt(stages[at]!);
        if (p === null || !writes(program[p]!)) continue;
        const reg = x.srcs.find((s) => s === program[p]!.dest);
        if (!reg) continue;
        if (options.forwarding && program[p]!.op !== "lw") continue;
        hazard = { consumer: id, producer: p, reg, kind: options.forwarding ? "load-use" : "raw" };
        break;
      }
    }

    cycles.push({ n, stages, hazard, forwards, write, read, retired, stalls, regs: { ...regs } });
    if (retired === program.length) break;
  }
  return { cycles, regs, mem };
}

/** The classic diagram: for every instruction, the stage it was in at each cycle ("" = not in the line). */
export function diagram(cycles: Cycle[], count: number) {
  return Array.from({ length: count }, (_, i) =>
    cycles.map((c) => {
      const s = c.stages.findIndex((slot) => slot?.kind === "instr" && slot.i === i);
      if (s < 0) return "";
      // an instruction held in ID (or IF behind it) shows the stage again, marked as a stall
      const held = cycles[c.n + 1] && cycles[c.n + 1]!.stages[s]?.kind === "instr" && (cycles[c.n + 1]!.stages[s] as { i: number }).i === i;
      return held ? `${STAGES[s]}*` : STAGES[s]!;
    }),
  );
}
