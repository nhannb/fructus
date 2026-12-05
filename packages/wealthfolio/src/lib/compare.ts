// A term's figures under two sets of rules, side by side: what moving the term to other rules would change. Used
// before a term is moved to a newer version of its template's rules; nothing changes until the user confirms.
import { calculate } from '@fructus/engine';
import { toDeposit, type Term } from './engine.ts';
import type { Template } from './templates.ts';

export interface Comparison {
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

/** A term's figures under its current rules and under other rules: what moving it would change. */
export function compareRules(t: Term, before: Template['rules'], after: Template['rules'], today: string, currency: string): Comparison[] {
  const a = calculate(toDeposit(t, currency), before, today);
  const b = calculate(toDeposit(t, currency), after, today);
  const row = (label: string, x: string, y: string) => ({ label, before: x, after: y, changed: x !== y });
  const early = (c: typeof a) => (c.earlyWithdrawal.allowed ? c.earlyWithdrawal.net.toFixed() : `not allowed (${c.earlyWithdrawal.net.toFixed()} if agreed)`);
  return [
    row('Interest at maturity, after tax', a.expected.net.toFixed(), b.expected.net.toFixed()),
    row('Earned so far, before tax', a.accrued.gross.toFixed(), b.accrued.gross.toFixed()),
    row('If withdrawn today, after tax', early(a), early(b)),
    row('Payments', String(a.payments.length), String(b.payments.length)),
    ...a.assumptions.map((x, i) => row('Rules', x, b.assumptions[i] ?? '')).filter((r) => r.changed)
  ];
}
