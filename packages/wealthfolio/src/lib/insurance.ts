// Deposit insurance: per bank (the value of a custom field) and currency, principal plus interest earned so far, against
// the insured limit of each term's template. Information only: the limit is the template's, not checked against a
// deposit-insurance scheme's current terms.
import { figures, plus, type Rules, type Term } from './engine.ts';

/**
 * Per value of a field (the bank): principal plus interest earned so far, against the deposit-insurance limit. Each
 * term counts under its own template's limit (`limitFor`), and only when its account is in that limit's currency.
 * Values are compared ignoring case and spaces at the ends.
 */
export function insurance(terms: Term[], today: string, base: Rules, field: string,
  limitFor: (t: Term) => { limit: number; currency: string } | undefined, currencyOf: (accountId: string) => string | undefined) {
  const out = new Map<string, { value: string; exposure: number; limit: number; currency: string; over: boolean }>();
  if (!field) return out;
  for (const t of terms) {
    const v = t.fields?.[field]?.trim();
    const lim = limitFor(t);
    if (!v || !lim || currencyOf(t.accountId) !== lim.currency) continue;
    const key = `${v.toLowerCase()}|${lim.currency}`;
    const e = out.get(key) ?? { value: v, exposure: 0, limit: lim.limit, currency: lim.currency, over: false };
    e.exposure = plus(e.exposure, plus(t.amount, figures(t, today, base).earned));
    e.limit = Math.min(e.limit, lim.limit);
    out.set(key, e);
  }
  for (const e of out.values()) e.over = e.exposure > e.limit;
  return out;
}
