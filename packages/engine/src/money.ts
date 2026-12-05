// Money is an amount in one currency. Amounts in different currencies are never added together: totals are kept per
// currency, and converting needs a rate the caller gives explicitly. The engine never looks up exchange rates.
import { dec, ZERO, type Decimal, type DecimalLike } from './decimal.ts';

export interface Money {
  amount: Decimal;
  /** ISO 4217 code, such as VND or EUR. XXX means "no currency" (an amount not yet tied to an account). */
  currency: string;
}

const CODE = /^[A-Z]{3}$/;

export function money(amount: DecimalLike, currency: string): Money {
  if (!CODE.test(currency)) throw new RangeError(`Currency: a three-letter ISO code, not "${currency}"`);
  return { amount: dec(amount), currency };
}

export class CurrencyMismatchError extends Error {
  constructor(a: string, b: string) {
    super(`Cannot combine ${a} and ${b} without an explicit exchange rate`);
    this.name = 'CurrencyMismatchError';
  }
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new CurrencyMismatchError(a.currency, b.currency);
  return { amount: a.amount.plus(b.amount), currency: a.currency };
}

/** A total per currency, in first-seen order. */
export function totalsByCurrency(items: Iterable<Money>): Map<string, Decimal> {
  const out = new Map<string, Decimal>();
  for (const m of items) out.set(m.currency, (out.get(m.currency) ?? ZERO).plus(m.amount));
  return out;
}

/** `m` in `to` at `rate` (units of `to` per one unit of `m.currency`), given by the caller. Not rounded. */
export function convert(m: Money, to: string, rate: DecimalLike): Money {
  if (m.currency === to) return m;
  const r = dec(rate);
  if (!r.isPositive() || r.isZero()) throw new RangeError(`Exchange rate ${m.currency}→${to}: above 0`);
  return money(m.amount.times(r), to);
}
