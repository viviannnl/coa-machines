/**
 * A single-cycle MIPS datapath (the classic textbook one): add, sub, and, or, slt, lw, sw, beq.
 *
 * Control comes from one table (the main control unit) plus the ALU control, exactly as in the
 * standard design. `execute` runs one instruction and returns every value on every wire, so the
 * machine can show what travels where and the tests can check it against plain arithmetic.
 */

export type Kind = "R" | "lw" | "sw" | "beq";
export type Funct = "add" | "sub" | "and" | "or" | "slt";
export type Bit = 0 | 1 | "X";

export interface Instr {
  op: Funct | "lw" | "sw" | "beq";
  rd?: string;
  rs: string;
  rt: string;
  /** lw/sw: byte offset; beq: offset in instructions from PC + 4 */
  imm?: number;
  text: string;
}

export const R = (op: Funct, rd: string, rs: string, rt: string): Instr => ({ op, rd, rs, rt, text: `${op} ${rd}, ${rs}, ${rt}` });
export const LW = (rt: string, imm: number, rs: string): Instr => ({ op: "lw", rs, rt, imm, text: `lw ${rt}, ${imm}(${rs})` });
export const SW = (rt: string, imm: number, rs: string): Instr => ({ op: "sw", rs, rt, imm, text: `sw ${rt}, ${imm}(${rs})` });
export const BEQ = (rs: string, rt: string, imm: number): Instr => ({ op: "beq", rs, rt, imm, text: `beq ${rs}, ${rt}, ${imm}` });

export const kindOf = (x: Instr): Kind => (x.op === "lw" || x.op === "sw" || x.op === "beq" ? x.op : "R");

export interface Signals {
  RegDst: Bit;
  ALUSrc: Bit;
  MemtoReg: Bit;
  RegWrite: Bit;
  MemRead: Bit;
  MemWrite: Bit;
  Branch: Bit;
  ALUOp: "00" | "01" | "10";
}

/** The main control unit: one row per instruction kind. */
export const CONTROL: Record<Kind, Signals> = {
  R: { RegDst: 1, ALUSrc: 0, MemtoReg: 0, RegWrite: 1, MemRead: 0, MemWrite: 0, Branch: 0, ALUOp: "10" },
  lw: { RegDst: 0, ALUSrc: 1, MemtoReg: 1, RegWrite: 1, MemRead: 1, MemWrite: 0, Branch: 0, ALUOp: "00" },
  sw: { RegDst: "X", ALUSrc: 1, MemtoReg: "X", RegWrite: 0, MemRead: 0, MemWrite: 1, Branch: 0, ALUOp: "00" },
  beq: { RegDst: "X", ALUSrc: 0, MemtoReg: "X", RegWrite: 0, MemRead: 0, MemWrite: 0, Branch: 1, ALUOp: "01" },
};

/** ALU control: ALUOp, and for R-type the funct field, choose the operation. */
export function aluControl(op: Signals["ALUOp"], funct?: Funct): Funct {
  if (op === "00") return "add";
  if (op === "01") return "sub";
  return funct!;
}

export function alu(f: Funct, a: number, b: number) {
  switch (f) {
    case "add": return a + b;
    case "sub": return a - b;
    case "and": return a & b;
    case "or": return a | b;
    case "slt": return a < b ? 1 : 0;
  }
}

export interface State {
  pc: number;
  regs: Record<string, number>;
  mem: Record<number, number>;
}

export interface Exec {
  instr: Instr;
  kind: Kind;
  pc: number;
  pcPlus4: number;
  signals: Signals;
  aluOp: Funct;
  /** register file reads */
  a: number;
  b: number;
  imm: number | null;
  /** what the ALUSrc switch lets through as the ALU's second input */
  aluB: number;
  aluOut: number;
  zero: boolean;
  /** branch target: PC + 4 + offset × 4 */
  target: number | null;
  taken: boolean;
  memRead: number | null;
  memWrite: { addr: number; value: number } | null;
  /** register written, and the value (after the MemtoReg switch) */
  write: { reg: string; value: number } | null;
  next: State;
}

export function execute(x: Instr, s: State): Exec {
  const kind = kindOf(x);
  const signals = CONTROL[kind];
  const aluOp = aluControl(signals.ALUOp, kind === "R" ? (x.op as Funct) : undefined);
  const a = s.regs[x.rs] ?? 0;
  const b = s.regs[x.rt] ?? 0;
  const imm = x.imm ?? null;
  const aluB = signals.ALUSrc === 1 ? imm! : b;
  const aluOut = alu(aluOp, a, aluB);
  const zero = aluOut === 0;
  const pcPlus4 = s.pc + 4;
  const target = kind === "beq" ? pcPlus4 + imm! * 4 : null;
  const taken = signals.Branch === 1 && zero;
  const regs = { ...s.regs };
  const mem = { ...s.mem };
  const memRead = signals.MemRead === 1 ? mem[aluOut] ?? 0 : null;
  let memWrite: Exec["memWrite"] = null;
  if (signals.MemWrite === 1) {
    mem[aluOut] = b;
    memWrite = { addr: aluOut, value: b };
  }
  let write: Exec["write"] = null;
  if (signals.RegWrite === 1) {
    const reg = signals.RegDst === 1 ? x.rd! : x.rt;
    const value = signals.MemtoReg === 1 ? memRead! : aluOut;
    regs[reg] = value;
    write = { reg, value };
  }
  return { instr: x, kind, pc: s.pc, pcPlus4, signals, aluOp, a, b, imm, aluB, aluOut, zero, target, taken, memRead, memWrite, write, next: { pc: taken ? target! : pcPlus4, regs, mem } };
}

/** Run a program from PC 0 until the PC leaves it (or a step budget runs out). */
export function run(program: Instr[], start: Omit<State, "pc">, budget = 64) {
  let state: State = { pc: 0, ...start };
  const steps: Exec[] = [];
  while (state.pc / 4 < program.length && state.pc >= 0 && steps.length < budget) {
    const e = execute(program[state.pc / 4]!, state);
    steps.push(e);
    state = e.next;
  }
  return { steps, state };
}
