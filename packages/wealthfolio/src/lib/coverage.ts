// Coverage: the principal of the terms on an account against the account's balance in Wealthfolio. A term is a
// record kept by the add-on, not money moved: when the terms on an account add up to more than its balance, a term is
// probably recorded on the wrong account or the balance is not up to date.
import { plus, principalOf, type Term } from './engine.ts';

/** Per account: the money in its terms against its latest known balance. */
export function coverage(terms: Term[], balances: Map<string, number>) {
  const out = new Map<string, { inTerms: number; balance: number; balanceKnown: boolean; over: boolean }>();
  for (const t of terms) {
    const c = out.get(t.accountId) ?? {
      inTerms: 0, balance: balances.get(t.accountId) ?? 0, balanceKnown: balances.has(t.accountId), over: false
    };
    c.inTerms = plus(c.inTerms, principalOf(t));
    out.set(t.accountId, c);
  }
  for (const c of out.values()) c.over = c.balanceKnown && c.inTerms > c.balance;
  return out;
}

/** Terms on an account whose recorded principal exceeds its latest known balance cannot fund a reliable plan. */
export function plannerEligibleTerms(terms: Term[], balances: Map<string, number>): Term[] {
  const accounts = coverage(terms, balances);
  return terms.filter((t) => !accounts.get(t.accountId)?.over);
}

/** Cash the planner may use after subtracting recorded term principal and the user's reserve. */
export function plannerCashAvailable(balance: number, inTerms: number, reserve: number): number {
  return Math.max(0, plus(plus(balance, -inTerms), -reserve));
}
