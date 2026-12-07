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
 * Every term's payments matched at once: pass closed terms too, so the interest the bank paid a closed term stays its
 * own and is never taken for another term on the same account. Recorded postings fill in what matching missed.
 */
export function matchTerms(terms: Term[], base: Rules, paid: Paid[], postings: Parameters<typeof withPostings>[1], today: string) {
  return withPostings(matchPayments(terms.flatMap((t) => schedule(t, base)), paid, today), postings, terms);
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
