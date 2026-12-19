/**
 * A ripple-carry adder built from full adders, with gate-level timing.
 *
 * Each column computes p = a XOR b and g = a AND b one gate delay after its inputs are set.
 * Then sum = p XOR cin (one more gate after both p and cin are ready) and
 * cout = g OR (p AND cin) (two more gates). So the carry gains 2 gate delays per column, and the
 * last column settles 2n + 1 delays after the inputs change. This is the usual worst-case
 * (static) timing: the circuit has to wait this long whatever the numbers are.
 */

export type Bit = 0 | 1;

export interface Column {
  i: number;
  a: Bit;
  b: Bit;
  cin: Bit;
  s: Bit;
  cout: Bit;
  /** gate delays after the inputs change at which each signal is valid */
  cinAt: number;
  sumAt: number;
  coutAt: number;
}

export function fullAdd(a: Bit, b: Bit, cin: Bit): { s: Bit; cout: Bit } {
  const p = (a ^ b) as Bit;
  return { s: (p ^ cin) as Bit, cout: ((a & b) | (p & cin)) as Bit };
}

const bitOf = (v: number, i: number) => ((v >> i) & 1) as Bit;

export function ripple(a: number, b: number, cin: Bit, n = 4) {
  const cols: Column[] = [];
  let carry = cin;
  let at = 0;
  for (let i = 0; i < n; i++) {
    const ai = bitOf(a, i);
    const bi = bitOf(b, i);
    const { s, cout } = fullAdd(ai, bi, carry);
    const ready = Math.max(at, 1);
    cols.push({ i, a: ai, b: bi, cin: carry, s, cout, cinAt: at, sumAt: ready + 1, coutAt: ready + 2 });
    carry = cout;
    at = ready + 2;
  }
  const sum = cols.reduce((v, c) => v | (c.s << c.i), 0);
  const last = cols[n - 1]!;
  return {
    cols,
    sum,
    cout: last.cout,
    /** signed overflow: the carry into the top column differs from the carry out of it */
    v: (last.cin ^ last.cout) as Bit,
    total: Math.max(last.coutAt, last.sumAt),
  };
}

/** Gate delays for an n-bit ripple-carry adder to settle. */
export const settleTime = (n: number) => 2 * n + 1;
