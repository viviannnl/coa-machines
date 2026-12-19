/**
 * The textbook (Patterson & Hennessy) ALU, 4 bits wide, built from four 1-bit slices.
 *
 * Every slice works out all of its answers at once: a AND b', a OR b', the full-adder sum of
 * a + b' + carry-in, and Less. b' is b, or NOT b when Bnegate is on. The operation only picks
 * which of those answers each slice puts out. Bnegate also feeds the first carry-in, so with it on
 * the adder computes a + NOT b + 1 = a - b. For slt, every slice's Less input is 0 except slice
 * 0's, which gets Set: the sign of a - b, corrected for overflow (sum bit 3 XOR overflow), so the
 * answer is 0001 exactly when a < b as signed numbers. Zero is 1 when all four result bits are 0.
 *
 * ALU control lines are the 4 bits Ainvert Bnegate Operation(2), as in the MIPS textbook.
 */
import { fullAdd, type Bit } from "./adder.ts";

export const OPS = ["and", "or", "add", "sub", "slt"] as const;
export type AluOp = (typeof OPS)[number];

/** Which of a slice's answers the operation picks. */
export const LANES = ["and", "or", "sum", "less"] as const;
export type Lane = (typeof LANES)[number];

export const OP_INFO: Record<AluOp, { control: string; bnegate: Bit; lane: Lane; symbol: string }> = {
  and: { control: "0000", bnegate: 0, lane: "and", symbol: "&" },
  or: { control: "0001", bnegate: 0, lane: "or", symbol: "|" },
  add: { control: "0010", bnegate: 0, lane: "sum", symbol: "+" },
  sub: { control: "0110", bnegate: 1, lane: "sum", symbol: "−" },
  slt: { control: "0111", bnegate: 1, lane: "less", symbol: "<" },
};

export interface Slice {
  i: number;
  a: Bit;
  b: Bit;
  /** b after the Bnegate inverter */
  bb: Bit;
  cin: Bit;
  and: Bit;
  or: Bit;
  sum: Bit;
  cout: Bit;
  less: Bit;
  /** what this slice puts out for the chosen operation */
  out: Bit;
}

const bitOf = (v: number, i: number) => ((v >> i) & 1) as Bit;
export const signed4 = (v: number) => (v & 8 ? v - 16 : v);

export function alu(a: number, b: number, op: AluOp, n = 4) {
  const { bnegate, lane } = OP_INFO[op];
  const slices: Omit<Slice, "less" | "out">[] = [];
  let carry: Bit = bnegate;
  for (let i = 0; i < n; i++) {
    const ai = bitOf(a, i);
    const bi = bitOf(b, i);
    const bb = (bi ^ bnegate) as Bit;
    const { s, cout } = fullAdd(ai, bb, carry);
    slices.push({ i, a: ai, b: bi, bb, cin: carry, and: (ai & bb) as Bit, or: (ai | bb) as Bit, sum: s, cout });
    carry = cout;
  }
  const top = slices[n - 1]!;
  const v = (top.cin ^ top.cout) as Bit;
  /** the sign of a - b with the overflow corrected: 1 when a < b as signed numbers */
  const set = (top.sum ^ v) as Bit;
  const full: Slice[] = slices.map((s) => {
    const less = (s.i === 0 ? set : 0) as Bit;
    const out = (lane === "and" ? s.and : lane === "or" ? s.or : lane === "sum" ? s.sum : less) as Bit;
    return { ...s, less, out };
  });
  const result = full.reduce((r, s) => r | (s.out << s.i), 0);
  return { slices: full, result, zero: (result === 0 ? 1 : 0) as Bit, set, cout: top.cout, v, lane, bnegate };
}
