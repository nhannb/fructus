// The Archive: closed terms, newest first by year, each as the whole run of its periods (the renewals and the last
// one, which was closed) with what each earned and where the rules changed.
import { plus, principalOf, type Rules, type Term } from './engine.ts';
import { sameRules } from './templates.ts';

export interface ArchivedPeriod {
  start: string;
  months: number;
  /** The period's principal, with its top-ups. */
  amount: number;
  rate: number;
  /** The period's interest: what the bank paid, or the projection; null when no amount was recorded. */
  interest: number | null;
  /** Where the figure comes from: paid and matched, projected, or (for a period renewed without its interest) paid out. */
  basis: 'actual' | 'estimated' | 'paid-out' | 'unknown';
  /** For a renewal: whether the interest went into the next period's principal. */
  rolledOver: boolean;
  /** The last period, the one that was closed. */
  closed: boolean;
  rules?: Rules;
  rule?: { id: string; version: number };
  /** The rules to show: the first period's, and any that differ from the period before. */
  showRules: boolean;
}

/** Every period of a closed term, oldest first, the closed one last. `rules`: the term's own (the last period's). */
export function periodsOf(t: Term, rules: Rules, rule?: { id: string; version: number }): ArchivedPeriod[] {
  const ended: Omit<ArchivedPeriod, 'showRules'>[] = (t.history ?? []).map((h) => {
    const basis = h.rolloverBasis === 'actual' ? 'actual' : h.rolloverBasis === 'estimated' ? 'estimated'
      : h.paid !== null ? (h.rolloverBasis === 'none' ? 'paid-out' : 'actual') : 'unknown';
    const interest = h.rolloverBasis === 'estimated' ? h.rolledOverInterest ?? null : h.paid;
    return { start: h.start, months: h.months, amount: principalOf(h), rate: h.rate, interest, basis, rolledOver: h.rolloverBasis === 'actual' || h.rolloverBasis === 'estimated',
      closed: false, ...(h.rules ? { rules: h.rules } : {}), ...(h.rule ? { rule: h.rule } : {}) };
  });
  const last: Omit<ArchivedPeriod, 'showRules'> = {
    start: t.start, months: t.months, amount: principalOf(t), rate: t.rate, interest: t.closedInterest ?? null,
    basis: t.closedInterest === undefined ? 'unknown' : t.closedInterestBasis === 'actual' ? 'actual' : 'estimated',
    rolledOver: false, closed: true, rules, ...(rule ? { rule } : {})
  };
  const all = [...ended, last];
  return all.map((p, i) => {
    const before = all.slice(0, i).reverse().find((x) => x.rules)?.rules;
    return { ...p, showRules: Boolean(p.rules) && (!before || !sameRules(before, p.rules!)) };
  });
}

/** The interest of all periods with an amount, summed exactly, and how many periods have none recorded. */
export function totalInterest(periods: ArchivedPeriod[]): { amount: number; unrecorded: number } {
  return {
    amount: periods.reduce((s, p) => (p.interest === null ? s : plus(s, p.interest)), 0),
    unrecorded: periods.filter((p) => p.interest === null).length
  };
}

/** Closed terms by the year they were closed, newest year first, newest first within it. */
export function archiveGroups<T extends Term>(terms: T[]): { year: string; terms: T[] }[] {
  const sorted = terms.filter((t) => t.closedAt).sort((a, b) => b.closedAt!.localeCompare(a.closedAt!) || a.id.localeCompare(b.id));
  const out: { year: string; terms: T[] }[] = [];
  for (const t of sorted) {
    const year = t.closedAt!.slice(0, 4);
    if (out.at(-1)?.year !== year) out.push({ year, terms: [] });
    out.at(-1)!.terms.push(t);
  }
  return out;
}
