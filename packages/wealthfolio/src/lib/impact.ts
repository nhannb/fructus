// The impact preview: what an action on a chosen day does to a term. Interest earned after tax, day by day from the
// term's start to its maturity, as it is and after the action, and the change at maturity. Nothing is saved.
import {
  addDays, addMonths, calculate, simulateWithdrawal, withdrawnPart, type Deposit, type PlanSource, type PlanStep, type Rules as EngineRules,
  type WithdrawalSimulation
} from '@fructus/engine';
import { dueOf, rulesOf, toDeposit, type Rules, type Term } from './engine.ts';

export interface ImpactPoint {
  date: string;
  /** Interest earned up to this day, after tax: as it is. */
  before: number;
  /** The same after the action (before the action's day, the same as `before`). */
  after: number;
}

export interface Impact {
  points: ImpactPoint[];
  /** The action's day. */
  date: string;
  due: string;
  /** Interest at maturity after tax, as it is and after the action (after charges, for a withdrawal). */
  before: number;
  after: number;
  change: number;
}

/** At most this many samples on a term, so a long term stays quick to draw. */
const MAX_POINTS = 48;

/** The days a term is drawn on: its start, about every month to maturity (fewer for long terms), and the given days. */
export function sampleDays(start: string, months: number, due: string, extra: string[] = []): string[] {
  const step = Math.max(1, Math.ceil(months / MAX_POINTS));
  const days = new Set<string>([start, due]);
  for (let m = step; m < months; m += step) days.add(addMonths(start, m));
  for (const d of extra) if (d >= start && d <= due) days.add(d);
  return [...days].sort();
}

// With what recorded withdrawals settled: from their day, and in full at maturity.
const earned = (d: Deposit, r: EngineRules, day: string) => {
  const c = calculate(d, r, day);
  return c.withdrawals.filter((w) => w.date <= day).reduce((x, w) => x.plus(w.net), c.accrued.net);
};
const atMaturity = (d: Deposit, r: EngineRules) => {
  const c = calculate(d, r, d.start);
  return c.withdrawals.reduce((x, w) => x.plus(w.net), c.expected.net);
};

/**
 * A change to a term's own data, such as top-ups added or removed: `before` and `after` are the term without and with
 * the change. `date` is the change's day, marked on the chart.
 */
export function impactOfChange(before: Term, after: Term, base: Rules, date: string): Impact {
  const r = rulesOf(before, base);
  const a = toDeposit(before);
  const b = toDeposit(after);
  const due = dueOf(before);
  const points = sampleDays(before.start, before.months, due, [date]).map((day) => ({
    date: day, before: earned(a, r, day).toNumber(), after: earned(b, rulesOf(after, base), day).toNumber()
  }));
  const x = atMaturity(a, r);
  const y = atMaturity(b, rulesOf(after, base));
  return { points, date, due, before: x.toNumber(), after: y.toNumber(), change: y.minus(x).toNumber() };
}

/**
 * Withdrawing `amount` on `date`: the engine's simulation, and the interest curve after it. Up to that day nothing
 * changes; on it, the part withdrawn stops earning, and its interest becomes what the early-withdrawal rule pays, less
 * the charges. The rest goes on to maturity. The change at maturity is the simulation's cost against holding.
 */
export function impactOfWithdrawal(t: Term, base: Rules, currency: string, date: string, amount: string | number):
  { impact: Impact; simulation: WithdrawalSimulation } {
  const r = rulesOf(t, base);
  const d = toDeposit(t, currency);
  const simulation = simulateWithdrawal(d, r, { date, amount });
  const part = withdrawnPart(d, simulation.amount);
  const settled = simulation.recalculatedInterest.minus(simulation.penaltyTotal);
  const due = dueOf(t);
  // The day before too, so the drop on the withdrawal day is drawn straight down.
  const points = sampleDays(t.start, t.months, due, [addDays(date, -1), date]).map((day) => {
    const before = earned(d, r, day);
    const after = day < date ? before : before.minus(earned(part, r, day)).plus(settled);
    return { date: day, before: before.toNumber(), after: after.toNumber() };
  });
  const x = atMaturity(d, r);
  const y = date >= due ? x : x.minus(simulation.financialImpact);
  return { impact: { points, date, due, before: x.toNumber(), after: y.toNumber(), change: y.minus(x).toNumber() }, simulation };
}

export interface DepositImpact {
  id: string;
  label: string;
  /** Principal the plan takes from it. */
  amount: number;
  /** Interest at maturity after tax, as it is. */
  before: number;
  /** Of that interest: what is kept, and what is given up by breaking early. */
  kept: number;
  givenUp: number;
  /** The contract's charges for breaking it (not interest). */
  charges: number;
}

/** For each deposit a plan breaks early: its interest at maturity, what is kept and given up, and the charges. */
export function planImpacts(steps: PlanStep[], sources: PlanSource[]): DepositImpact[] {
  const byId = new Map(sources.map((s) => [s.deposit.id, s]));
  return steps.flatMap((s) => {
    const source = byId.get(s.id);
    if (s.kind !== 'break' || !s.simulation || !source) return [];
    const before = atMaturity(source.deposit, source.rules);
    const givenUp = s.simulation.interestReduction.isNegative() ? before.minus(before) : s.simulation.interestReduction;
    return [{
      id: s.id, label: s.label, amount: s.amount.toNumber(), before: before.toNumber(),
      kept: before.minus(givenUp).toNumber(), givenUp: givenUp.toNumber(), charges: s.simulation.penaltyTotal.toNumber()
    }];
  });
}
