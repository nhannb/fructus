// Day-count conventions: how the time between two dates becomes a fraction of a year. Banks do not all read these the
// same way; the exact reading used here is written next to each one.
import { daysBetween } from './dates.ts';
import { dec, ZERO, type Decimal } from './decimal.ts';
import type { DayCount } from './rules.ts';

export const DAY_COUNTS: Record<DayCount, string> = {
  act365: 'Actual/365 (Fixed): the actual days between the dates, over 365, also in leap years',
  act360: 'Actual/360: the actual days between the dates, over 360',
  '30/360': '30/360 (US bond basis): each month counts 30 days; a 31st start becomes the 30th, and a 31st end becomes the 30th when the start is the 30th or 31st'
};

/** Years from a to b (YYYY-MM-DD) by a day count; 0 when b is not after a. Exact (a Decimal ratio). */
export function yearFraction(a: string, b: string, dc: DayCount): Decimal {
  if (b <= a) return ZERO;
  if (dc === 'act365') return dec(daysBetween(a, b)).div(365);
  if (dc === 'act360') return dec(daysBetween(a, b)).div(360);
  if (dc !== '30/360') throw new RangeError(`Day count: ${String(dc)}`);
  const [y1, m1] = [+a.slice(0, 4), +a.slice(5, 7)];
  const [y2, m2] = [+b.slice(0, 4), +b.slice(5, 7)];
  let [d1, d2] = [+a.slice(8, 10), +b.slice(8, 10)];
  if (d1 === 31) d1 = 30;
  if (d2 === 31 && d1 >= 30) d2 = 30;
  return dec(360 * (y2 - y1) + 30 * (m2 - m1) + (d2 - d1)).div(360);
}
