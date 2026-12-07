// Renewal: a due term continues as a new period on the same record. The ended period moves to the term's history.
import { plus, schedule, dueOf, type Rules, type Term } from './engine.ts';

/**
 * The next term after a due one. 'all' adds the final interest (what was paid, else what was expected, after tax) to
 * the amount; 'principal' keeps it. New rate and length default to the old ones. The term just ended goes to history.
 */
export function renew(t: Term, mode: 'all' | 'principal', base: Rules, opts: {
  rate?: number | string; months?: number | string; paid?: number; rule?: { id: string; version: number };
} = {}): Term {
  if (mode !== 'all' && mode !== 'principal') throw new Error(`renew: mode ${mode}`);
  const last = schedule(t, base).at(-1)!;
  const got = opts.paid ?? last.net;
  const rolledOverInterest = mode === 'all' ? got : 0;
  return {
    ...t,
    amount: mode === 'all' ? plus(t.amount, got) : t.amount,
    rate: Number(opts.rate ?? t.rate),
    start: dueOf(t),
    months: Number(opts.months ?? t.months),
    history: [...(t.history ?? []), {
      start: t.start, months: t.months, amount: t.amount, rate: t.rate, paid: opts.paid ?? null,
      rolloverBasis: mode === 'principal' ? 'none' : opts.paid === undefined ? 'estimated' : 'actual', rolledOverInterest,
      rules: structuredClone(base), ...(opts.rule ? { rule: { ...opts.rule } } : {})
    }]
  };
}
