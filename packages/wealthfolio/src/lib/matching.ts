// Received interest: the bank's INTEREST activities in Wealthfolio, matched to the payments a term's rules expect,
// and each term's status from them. Matching reads activities only; it never creates or changes one.
import { addDays, daysBetween } from '@fructus/engine';
import { figures, schedule, type Payment, type Rules, type Term } from './engine.ts';

export interface Paid {
  id: string;
  accountId: string;
  date: string;
  amount: number;
}

/**
 * The bank's INTEREST for each payment that has fallen due: an activity on the term's account dated from `before`
 * days ahead of the payment to `after` days past it, not taken by another payment, closest to the expected amount
 * (net or gross, whichever is nearer: some people record interest before tax). Key: `${termId}|${date}`.
 */
export function matchPayments(payments: Payment[], paid: Paid[], today: string, { before = 7, after = 31 } = {}) {
  const taken = new Set<string>();
  const out = new Map<string, Paid>();
  const dueNow = payments.filter((p) => p.date <= addDays(today, before)).sort((a, b) => a.date.localeCompare(b.date));
  for (const p of dueNow) {
    const from = addDays(p.date, -before);
    const to = addDays(p.date, after);
    const off = (x: Paid) => Math.min(Math.abs(x.amount - p.net), Math.abs(x.amount - p.gross));
    const best = paid
      .filter((x) => x.accountId === p.accountId && !taken.has(x.id) && x.date >= from && x.date <= to)
      .sort((a, b) => off(a) - off(b) || a.date.localeCompare(b.date))[0];
    if (best) {
      taken.add(best.id);
      out.set(`${p.termId}|${p.date}`, best);
    }
  }
  return out;
}

/**
 * Matches plus what the add-on posted itself (its posting log): a posted payment counts as paid even when its
 * activity was since edited out of the match window, so the Record button never offers it again.
 */
export function withPostings(matched: Map<string, Paid>, postings: { depositId: string; date: string; hostTransactionId: string; net: string }[], terms: Term[]) {
  const out = new Map(matched);
  const accountOf = new Map(terms.map((t) => [t.id, t.accountId]));
  for (const p of postings) {
    const k = `${p.depositId}|${p.date}`;
    const accountId = accountOf.get(p.depositId);
    if (!out.has(k) && accountId) out.set(k, { id: p.hostTransactionId, accountId, date: p.date, amount: Number(p.net) });
  }
  return out;
}

/**
 * A term's ended periods (its renewal history) as terms of their own, so their payments can be matched: id
 * `<term id>~<n>`, the period's amount, rate, dates and rules (the term's own for history written before 0.6, which
 * kept none).
 */
export function endedPeriods(t: Term): Term[] {
  return (t.history ?? []).map((h, i) => ({
    id: `${t.id}~${i}`, accountId: t.accountId, amount: h.amount, rate: h.rate, start: h.start, months: h.months,
    ...(h.children?.length ? { children: h.children } : {}),
    ...(h.withdrawals?.length ? { withdrawals: h.withdrawals } : {}),
    ...(h.rules ?? t.rules ? { rules: h.rules ?? t.rules } : {})
  }));
}

/**
 * Every payment matched at once, so the bank's interest for one is never taken for another on the same account:
 * pass closed terms too, and each term's ended periods are included. Matches of ended periods are keyed by
 * `<term id>~<n>|<date>`, apart from the term's current ones. Recorded postings fill in what matching missed.
 */
export function matchTerms(terms: Term[], base: Rules, paid: Paid[], postings: Parameters<typeof withPostings>[1], today: string) {
  const payments = terms.flatMap((t) => [t, ...endedPeriods(t)]).flatMap((t) => schedule(t, base));
  return withPostings(matchPayments(payments, paid, today), postings, terms);
}

export type Status = 'upcoming' | 'running' | 'paid' | 'waiting' | 'late';

/** A term's state: not started, running, due and paid, due and waiting for the bank, or late (`lateAfter` days on). */
export function status(t: Term, today: string, base: Rules, matched: Map<string, Paid>, lateAfter = 7): Status {
  const f = figures(t, today, base);
  if (f.state !== 'due') return f.state;
  if (matched.has(`${t.id}|${f.due}`)) return 'paid';
  return daysBetween(f.due, today) > lateAfter ? 'late' : 'waiting';
}

/** Interest payments before maturity that are overdue and not matched (periodic payouts). */
export function missedPayouts(t: Term, today: string, base: Rules, matched: Map<string, Paid>, lateAfter = 7): Payment[] {
  return schedule(t, base).filter((p) => !p.final && daysBetween(p.date, today) > lateAfter && !matched.has(`${t.id}|${p.date}`));
}
