// Exact decimal arithmetic for money and rates. JavaScript numbers are binary floating point: 0.1 + 0.2 is not 0.3,
// and errors add up over a schedule of payments. Every amount and rate in the engine is a Decimal instead.
import DecimalJs from 'decimal.js';

/** Decimal with 34 significant digits (as IEEE 754 decimal128). Rounding of results is always explicit (`roundTo`). */
export const Decimal = DecimalJs.clone({ precision: 34, rounding: DecimalJs.ROUND_HALF_UP, toExpNeg: -40, toExpPos: 40 });
export type Decimal = DecimalJs;

/** What the engine accepts as a number: a Decimal, a decimal string ("5.5"), or a finite JS number. */
export type DecimalLike = DecimalJs | string | number;

export function dec(x: DecimalLike): Decimal {
  const d = new Decimal(x);
  if (!d.isFinite()) throw new RangeError(`Not a finite number: ${String(x)}`);
  return d;
}

export const ZERO = dec(0);

export const sum = (xs: Iterable<DecimalLike>): Decimal => {
  let s = ZERO;
  for (const x of xs) s = s.plus(dec(x));
  return s;
};

/**
 * How amounts are rounded. `half-up` rounds a half away from zero (2.5 → 3, -2.5 → -3); `half-even` to the even
 * neighbour (banker's rounding); `up` away from zero; `down` toward zero (truncation).
 */
export type RoundingMode = 'half-up' | 'half-even' | 'half-down' | 'up' | 'down';

export interface Rounding {
  /** Decimal places kept: 0 for whole units (VND, JPY), 2 for cents. */
  decimals: number;
  mode: RoundingMode;
}

export const ROUNDING_MODES: readonly RoundingMode[] = ['half-up', 'half-even', 'half-down', 'up', 'down'];

const MODES: Record<RoundingMode, DecimalJs.Rounding> = {
  'half-up': DecimalJs.ROUND_HALF_UP,
  'half-even': DecimalJs.ROUND_HALF_EVEN,
  'half-down': DecimalJs.ROUND_HALF_DOWN,
  up: DecimalJs.ROUND_UP,
  down: DecimalJs.ROUND_DOWN
};

export function roundTo(x: DecimalLike, r: Rounding): Decimal {
  if (!Number.isInteger(r.decimals) || r.decimals < 0 || r.decimals > 12) throw new RangeError(`Rounding: decimals ${r.decimals}`);
  const mode = MODES[r.mode];
  if (mode === undefined) throw new RangeError(`Rounding: mode ${String(r.mode)}`);
  return dec(x).toDecimalPlaces(r.decimals, mode);
}

/** An amount for a sentence: thousands grouped with commas, decimals as they are ("141425" → "141,425"). */
export function amountText(x: DecimalLike): string {
  const [int, frac] = dec(x).toFixed().split('.');
  const sign = int.startsWith('-') ? '-' : '';
  const grouped = int.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}${frac ? `.${frac}` : ''}`;
}
