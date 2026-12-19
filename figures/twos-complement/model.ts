export const BITS = 4;
export const MOD = 1 << BITS;
export const WEIGHTS = [-8, 4, 2, 1] as const;

export type Direction = 1 | -1;

export interface Turn {
  from: number;
  to: number;
  direction: Direction;
  flips: boolean[];
  carryOut: boolean;
  overflow: boolean;
}

export const wrap = (value: number) => ((value % MOD) + MOD) % MOD;

export const bitsOf = (value: number) => Array.from({ length: BITS }, (_, index) => (wrap(value) >> (BITS - 1 - index)) & 1);

export const bitText = (value: number) => bitsOf(value).join("");

export const unsignedOf = (value: number) => wrap(value);

export const signedOf = (value: number) => bitsOf(value).reduce((sum, bit, index) => sum + bit * WEIGHTS[index]!, 0);

export function turn(from: number, direction: Direction): Turn {
  const start = wrap(from);
  const to = wrap(start + direction);
  const flips = bitsOf(start).map((bit, index) => bit !== bitsOf(to)[index]);
  const carryOut = direction === 1 ? start === MOD - 1 : start === 0;
  const overflow = signedOf(start) + direction !== signedOf(to);
  return { from: start, to, direction, flips, carryOut, overflow };
}

export function flipBit(value: number, index: number) {
  return wrap(value) ^ (1 << (BITS - 1 - index));
}

export const signedText = (value: number) => {
  const signed = signedOf(value);
  return signed > 0 ? `+${signed}` : signed < 0 ? `−${-signed}` : "0";
};
