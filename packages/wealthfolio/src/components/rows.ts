// What a term shows, worked out once for the table, the mobile cards and the calendar.
import { newerRule } from '../lib/settings.ts';
import type { Template } from '../lib/templates.ts';
import { figures, rulesOf, schedule, type Figures, type Payment, type Rules, type Term } from '../lib/engine.ts';
import { missedPayouts, status, type Paid, type Status } from '../lib/matching.ts';

export const STATUS: Record<Status, { label: string; rank: number; variant: 'secondary' | 'success-subtle' | 'warning-subtle' | 'destructive-subtle' | 'info-subtle' }> = {
  late: { label: 'Due: no interest recorded', rank: 0, variant: 'destructive-subtle' },
  waiting: { label: 'Due: waiting for interest', rank: 1, variant: 'warning-subtle' },
  paid: { label: 'Paid', rank: 2, variant: 'success-subtle' },
  running: { label: 'Running', rank: 3, variant: 'secondary' },
  upcoming: { label: 'Not started', rank: 4, variant: 'info-subtle' }
};

export interface Row {
  t: Term;
  f: Figures;
  r: Rules;
  st: Status;
  got?: Paid;
  missed: Payment[];
  /** The payment the Record button would save, when recording is on. */
  toRecord?: Payment;
  /** Its template has a newer rule version than the one the term keeps. */
  upgrade?: { from: number; to: number };
}

export interface RowContext {
  today: string;
  base: Rules;
  matched: Map<string, Paid>;
  lateAfterDays: number;
  recordInterest: boolean;
  /** Your templates, to tell when a term's template has a newer version than its snapshot. */
  ownTemplates?: Template[];
}

/** `t` with its rules resolved (settings.resolved). */
export function rowOf(t: Term, c: RowContext): Row {
  const f = figures(t, c.today, c.base);
  const st = status(t, c.today, c.base, c.matched, c.lateAfterDays);
  const missed = missedPayouts(t, c.today, c.base, c.matched, c.lateAfterDays);
  const toRecord = !c.recordInterest ? undefined : st === 'waiting' || st === 'late' ? schedule(t, c.base).at(-1) : missed[0];
  return { t, f, r: rulesOf(t, c.base), st, got: c.matched.get(`${t.id}|${f.due}`), missed, toRecord, upgrade: newerRule(t, c.ownTemplates) };
}

export const statusLabel = (x: Row) => (x.st === 'paid' && x.got ? `Paid ${x.got.date}` : STATUS[x.st].label);
