// When money becomes available: each deposit classed as available, restricted or locked from its own withdrawal
// terms, a maturity ladder of principal, and concentration notes. Totals are always per currency.
//
//   available   can be taken out now without cost: matured, or early withdrawal keeps all the interest, no notice
//   restricted  can be taken out, at a cost (interest lost, a penalty) or after a notice period
//   locked      can't be taken out before maturity under the recorded contract
//
// Notes are information about timing, not advice.
import { addDays, daysBetween } from './dates.ts';
import { amountText, dec, sum, ZERO, type Decimal, type DecimalLike } from './decimal.ts';
import { apy, calculate, piecesOf, type Deposit } from './interest.ts';
import { simulateWithdrawal } from './withdrawal.ts';
import type { Rules } from './rules.ts';

export type LiquidityClass = 'available' | 'restricted' | 'locked';

export interface LiquidityItem {
  depositId: string;
  currency: string;
  principal: Decimal;
  class: LiquidityClass;
  /** When the principal can be had without cost: maturity, or today when available now. */
  freeOn: string;
  /** What taking it out today costs: interest given up of what was earned, plus the contract's charges. */
  earlyCost: Decimal;
  noticeDays: number;
  /** Why it is in its class, in words. */
  reason: string;
}

/** Cash outside deposits (a cash account's balance), counted as available. */
export interface CashItem {
  id: string;
  currency: string;
  amount: DecimalLike;
  reason?: string;
}

export function classify(d: Deposit, r: Rules, asOf: string): LiquidityItem {
  const c = calculate(d, r, asOf);
  const base = { depositId: d.id, currency: d.currency, principal: c.principal, noticeDays: c.earlyWithdrawal.noticeDays };
  if (c.state === 'matured') return { ...base, class: 'available', freeOn: asOf, earlyCost: ZERO, noticeDays: 0, reason: `Matured on ${c.maturity}` };
  const sim = simulateWithdrawal(d, r, { date: asOf < d.start ? d.start : asOf });
  if (!sim.allowed)
    return { ...base, class: 'locked', freeOn: c.maturity, earlyCost: ZERO, reason: `${sim.refusals.join(' ')} Free on ${c.maturity}.` };
  const notice = c.earlyWithdrawal.noticeDays;
  if (sim.costNow.lte(0) && !notice) return { ...base, class: 'available', freeOn: asOf, earlyCost: ZERO, reason: 'Can be withdrawn now, keeping the interest' };
  const why = [
    sim.interestForfeited.gt(0) ? `withdrawing now gives up ${amountText(sim.interestForfeited)} ${d.currency} of interest` : '',
    ...sim.penalties.map((p) => `${p.label.toLowerCase()} ${amountText(p.amount)} ${d.currency}`),
    sim.penaltyTotal.gt(sim.recalculatedInterest) ? 'part of the principal is lost' : '',
    notice ? `${notice} days' notice` : ''
  ].filter(Boolean).join('; ');
  return { ...base, class: 'restricted', freeOn: c.maturity, earlyCost: sim.costNow.gt(0) ? sim.costNow : ZERO, reason: `Free on ${c.maturity}; ${why}` };
}

export const cashItem = (c: CashItem, asOf: string): LiquidityItem => ({
  depositId: c.id, currency: c.currency, principal: dec(c.amount), class: 'available', freeOn: asOf, earlyCost: ZERO, noticeDays: 0,
  reason: c.reason ?? 'Cash outside deposits'
});

export interface Overview {
  currency: string;
  total: Decimal;
  available: Decimal;
  restricted: Decimal;
  locked: Decimal;
}

/** Totals per currency, by class. */
export function overview(items: LiquidityItem[]): Overview[] {
  const out = new Map<string, Overview>();
  for (const i of items) {
    const o = out.get(i.currency) ?? { currency: i.currency, total: ZERO, available: ZERO, restricted: ZERO, locked: ZERO };
    o.total = o.total.plus(i.principal);
    o[i.class] = o[i.class].plus(i.principal);
    out.set(i.currency, o);
  }
  return [...out.values()];
}

export const LADDER = [
  { id: 'now', label: 'Available now', upTo: 0 },
  { id: '30d', label: 'Within 30 days', upTo: 30 },
  { id: '90d', label: '31–90 days', upTo: 90 },
  { id: '180d', label: '91–180 days', upTo: 180 },
  { id: '365d', label: '181–365 days', upTo: 365 },
  { id: 'later', label: 'More than a year', upTo: Infinity }
] as const;

export interface Rung {
  id: (typeof LADDER)[number]['id'];
  label: string;
  principal: Decimal;
  count: number;
}

/**
 * Per currency, principal by when it can be had without cost (`freeOn`): the maturity ladder. Restricted money sits
 * at its maturity too: taking it out sooner costs something.
 */
export function ladder(items: LiquidityItem[], asOf: string): Map<string, Rung[]> {
  const out = new Map<string, Rung[]>();
  for (const i of items) {
    const rungs = out.get(i.currency) ?? LADDER.map((l) => ({ id: l.id, label: l.label, principal: ZERO, count: 0 }));
    const days = Math.max(0, daysBetween(asOf, i.freeOn));
    const k = LADDER.findIndex((l) => days <= l.upTo);
    rungs[k].principal = rungs[k].principal.plus(i.principal);
    rungs[k].count++;
    out.set(i.currency, rungs);
  }
  return out;
}

export interface Note {
  currency: string;
  kind: 'concentration' | 'below-target' | 'mostly-locked';
  message: string;
}

/**
 * Timing notes, per currency: much of the money not available now coming free within one short window; little
 * available against a target the user set; most of it locked. Information only.
 */
export function notes(items: LiquidityItem[], asOf: string, opts: { windowDays?: number; sharePct?: number; targets?: Map<string, DecimalLike> } = {}): Note[] {
  const windowDays = opts.windowDays ?? 30;
  const sharePct = opts.sharePct ?? 60;
  const out: Note[] = [];
  for (const o of overview(items)) {
    const tied = items.filter((i) => i.currency === o.currency && i.class !== 'available').sort((a, b) => a.freeOn.localeCompare(b.freeOn));
    const tiedTotal = sum(tied.map((i) => i.principal));
    if (tied.length >= 2 && tiedTotal.gt(0)) {
      let best = { amount: ZERO, from: '', n: 0 };
      for (const start of tied) {
        const end = addDays(start.freeOn, windowDays);
        const inWin = tied.filter((i) => i.freeOn >= start.freeOn && i.freeOn <= end);
        const amount = sum(inWin.map((i) => i.principal));
        if (amount.gt(best.amount)) best = { amount, from: start.freeOn, n: inWin.length };
      }
      const share = best.amount.div(tiedTotal).times(100);
      if (best.n >= 2 && share.gte(sharePct))
        out.push({ currency: o.currency, kind: 'concentration',
          message: `${share.toFixed(0)}% of the ${o.currency} not available now (${best.n} deposits) comes free within ${windowDays} days of ${best.from}.` });
    }
    const target = opts.targets?.get(o.currency);
    if (target !== undefined && o.available.lt(dec(target)))
      out.push({ currency: o.currency, kind: 'below-target', message: `${amountText(o.available)} ${o.currency} available now, below your target of ${amountText(target)}.` });
    if (o.total.gt(0) && o.locked.div(o.total).times(100).gte(75))
      out.push({ currency: o.currency, kind: 'mostly-locked', message: `${o.locked.div(o.total).times(100).toFixed(0)}% of the ${o.currency} is locked until maturity.` });
  }
  return out;
}

export interface InterestSummary {
  currency: string;
  principal: Decimal;
  expectedNet: Decimal;
  accruedNet: Decimal;
  /** Principal-weighted average nominal rate, %; absent when there is no principal. */
  averageRatePct?: Decimal;
  /** Principal-weighted average yield after tax, %: the APY (compounding counted) less the tax withheld. */
  averageNetYieldPct?: Decimal;
}

/**
 * A yield after inflation (Fisher): (1 + yield) / (1 + inflation) − 1, in %. The inflation rate is one you give: the
 * engine has no price data and fetches none.
 */
export function realYield(yieldPct: DecimalLike, inflationPct: DecimalLike): Decimal {
  const i = dec(inflationPct).div(100).plus(1);
  if (!i.isPositive() || i.isZero()) throw new RangeError('Inflation must be above −100%.');
  return dec(yieldPct).div(100).plus(1).div(i).minus(1).times(100);
}

/** Per currency: principal, expected and accrued interest (projections), and the weighted average rate. */
export function interestSummary(deposits: { deposit: Deposit; rules: Rules }[], asOf: string): InterestSummary[] {
  const out = new Map<string, InterestSummary & { weighted: Decimal; weightedNet: Decimal }>();
  for (const { deposit, rules } of deposits) {
    const c = calculate(deposit, rules, asOf);
    const s = out.get(c.currency) ?? { currency: c.currency, principal: ZERO, expectedNet: ZERO, accruedNet: ZERO, weighted: ZERO, weightedNet: ZERO };
    s.principal = s.principal.plus(c.principal);
    s.expectedNet = s.expectedNet.plus(c.expected.net);
    s.accruedNet = s.accruedNet.plus(c.accrued.net);
    // Weighted by each piece, as a top-up can have its own rate.
    for (const p of piecesOf(deposit)) {
      s.weighted = s.weighted.plus(p.principal.times(p.ratePct));
      s.weightedNet = s.weightedNet.plus(p.principal.times(apy(p.ratePct, rules.compounding)).times(dec(100).minus(rules.taxPct)).div(100));
    }
    out.set(c.currency, s);
  }
  return [...out.values()].map(({ weighted, weightedNet, ...s }) => ({
    ...s, ...(s.principal.gt(0) ? { averageRatePct: weighted.div(s.principal), averageNetYieldPct: weightedNet.div(s.principal) } : {})
  }));
}
