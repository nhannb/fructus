// Deposit insurance: per bank (the value of a custom field) and currency, principal plus interest earned so far, against
// the insured limit for the account's currency. Information only: the limits are the user's or the defaults below, not
// checked against a deposit-insurance scheme's current terms.
import { figures, plus, principalOf, type Rules, type Term } from './engine.ts';

/**
 * Deposit insurance per depositor per bank, by currency: the national schemes' limits as the built-in rules carried them
 * in add-on 0.5.0. A limit belongs to a country's scheme, not to a product, so it is set per currency. Settings can
 * override each one.
 */
export const DEFAULT_INSURANCE: Readonly<Record<string, number>> = {
  AUD: 250_000, CNY: 500_000, EUR: 100_000, GBP: 120_000, HKD: 800_000, INR: 500_000, JPY: 10_000_000,
  KRW: 100_000_000, SGD: 100_000, TWD: 3_000_000, USD: 250_000, VND: 125_000_000
};

/** The limits in force: the defaults, with the user's own figures over them. */
export const insuranceLimits = (own?: Record<string, number>): Record<string, number> => ({ ...DEFAULT_INSURANCE, ...(own ?? {}) });

/**
 * Per value of a field (the bank): principal plus interest earned so far, against the deposit-insurance limit of the
 * term's account currency (`limits`). A currency with no limit is not checked. Values are compared ignoring case and
 * spaces at the ends.
 */
export function insurance(terms: Term[], today: string, base: Rules, field: string,
  limits: Record<string, number>, currencyOf: (accountId: string) => string | undefined) {
  const out = new Map<string, { value: string; exposure: number; limit: number; currency: string; over: boolean }>();
  if (!field) return out;
  for (const t of terms) {
    const v = t.fields?.[field]?.trim();
    const currency = currencyOf(t.accountId);
    const limit = currency ? limits[currency] : undefined;
    if (!v || !currency || limit === undefined) continue;
    const key = `${v.toLowerCase()}|${currency}`;
    const e = out.get(key) ?? { value: v, exposure: 0, limit, currency, over: false };
    e.exposure = plus(e.exposure, plus(principalOf(t), figures(t, today, base).earned));
    out.set(key, e);
  }
  for (const e of out.values()) e.over = e.exposure > e.limit;
  return out;
}
