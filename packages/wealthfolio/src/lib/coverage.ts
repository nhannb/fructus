// Coverage: the principal of the terms on an account against the account's balance in Wealthfolio. A term is a
// record kept by the add-on, not money moved: when the terms on an account add up to more than its balance, a term is
// probably recorded on the wrong account or the balance is not up to date.
import { plus, type Term } from './engine.ts';

/** Per account: the money in its terms against its balance; `over` when the terms hold more than the account has. */
export function coverage(terms: Term[], balances: Map<string, number>) {
  const out = new Map<string, { inTerms: number; balance: number; over: boolean }>();
  for (const t of terms) {
    const c = out.get(t.accountId) ?? { inTerms: 0, balance: balances.get(t.accountId) ?? 0, over: false };
    c.inTerms = plus(c.inTerms, t.amount);
    out.set(t.accountId, c);
  }
  for (const c of out.values()) c.over = c.inTerms > c.balance;
  return out;
}
