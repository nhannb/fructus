// Rules in words, for built-in templates (read-only) and hints under the template picker.
import type { Compounding, DayCount, EarlyRule, Payout, Rules } from './engine.ts';

export const COMPOUNDING: Record<Compounding, string> = {
  simple: 'Simple', daily: 'Daily', monthly: 'Monthly', quarterly: 'Quarterly', semiannual: 'Half-yearly', annual: 'Yearly'
};
export const DAYCOUNT: Record<DayCount, string> = { act365: 'Actual/365', act360: 'Actual/360', '30/360': '30/360' };
export const PAYOUT: Record<Payout, string> = {
  maturity: 'At maturity', monthly: 'Monthly', quarterly: 'Quarterly', semiannual: 'Half-yearly', annual: 'Yearly'
};
export const EARLY_KINDS: Record<EarlyRule['kind'], string> = {
  demand: 'Demand rate for the time held',
  fraction: 'A share of the interest earned',
  tiered: 'A share of the rate, by time held',
  ratePenalty: 'The rate less a penalty',
  penaltyMonths: 'Interest less months of interest',
  none: 'No interest'
};

/** "6:50, 12:60" ⇄ steps; "12:3, 36:6" ⇄ by-term penalties. Pairs of numbers, sorted by the first. */
export const formatPairs = (xs: [number, number][]) => xs.map(([a, b]) => `${a}:${b}`).join(', ');
export function parsePairs(s: string): [number, number][] | undefined {
  const parts = s.split(/[,;\s]+/).filter(Boolean);
  const out: [number, number][] = [];
  for (const p of parts) {
    const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(p);
    if (!m) return undefined;
    out.push([Number(m[1]), Number(m[2])]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export function describeEarly(e: EarlyRule): string {
  switch (e.kind) {
    case 'demand': return `the demand rate (${e.rate}%) for the time held`;
    case 'fraction': return e.pct >= 100 ? 'all the interest earned' : `${e.pct}% of the interest earned`;
    case 'ratePenalty': return `the rate less ${e.points} points for the time held`;
    case 'none': return 'no interest';
    case 'penaltyMonths': {
      const steps = (e.byTerm ?? []).map((x) => `${x.months} up to ${x.upToMonths} months`);
      return `the interest less ${steps.length ? `${steps.join(', ')}, ${e.months} beyond` : e.months} months’ interest`;
    }
    case 'tiered': {
      if (!e.steps.length) return describeEarly(e.floorRate > 0 ? { kind: 'demand', rate: e.floorRate } : { kind: 'none' });
      const unit = e.by === 'months' ? ' months' : '% of the term';
      const steps = e.steps.map((x) => `${x.keepPct}% from ${x.from}${unit}`).join(', ');
      return `${e.floorRate}% at first, then a share of the rate: ${steps}`;
    }
  }
}

export function describe(r: Rules): string {
  const interest = r.compounding === 'simple' ? 'Simple interest' : `${COMPOUNDING[r.compounding]} compounding`;
  const paid = r.payout === 'maturity' ? 'paid at maturity' : `paid ${PAYOUT[r.payout].toLowerCase()}`;
  const tax = r.taxPct ? `${r.taxPct}% tax withheld` : 'no tax withheld';
  const a = r.access;
  const access = a?.early === 'not-allowed' ? ' No withdrawal before maturity.'
    : `${a?.minHoldingDays ? ` No withdrawal in the first ${a.minHoldingDays} days.` : ''}${a?.noticeDays ? ` ${a.noticeDays} days' notice.` : ''}`;
  const charges = (r.penalties ?? []).map((p) => p.basis === 'fixed' ? `a ${p.amount} fee` : p.basis === 'withdrawn-pct' ? `${p.pct}% of the amount` : `${p.bps} bp a year left`);
  const fees = charges.length ? ` Charges for withdrawing early: ${charges.join(', ')}.` : '';
  return `${interest}, ${DAYCOUNT[r.dayCount].toLowerCase()}, ${paid}, ${tax}. Breaking early pays ${describeEarly(r.early)}.${access}${fees}`;
}
