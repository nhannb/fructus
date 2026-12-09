// What taking money out of a deposit on a day would mean: allowed or not, the interest it would get, what that gives
// up, the contract's monetary charges (apart from interest), and the cash it would bring. A simulation: it reads the
// deposit and its rules and returns figures; it changes nothing and records nothing.
//
// Two measures of cost, both reported:
//   financialImpact  against holding to maturity: the interest reduction (expected − what early withdrawal pays) plus
//                    the charges. "What breaking it costs me compared with waiting."
//   costNow          against the interest already earned: interest forfeited (accrued − what it pays) plus the charges.
//                    "What I lose of what I have."
import { addDays } from './dates.ts';
import { yearFraction } from './daycount.ts';
import { amountText, dec, roundTo, sum, ZERO, type Decimal, type DecimalLike } from './decimal.ts';
import { calculate, maturityOf, monthsHeld, piecesOf, principalOf, type Deposit } from './interest.ts';
import { accessOf, roundingOf, type Penalty, type Rules } from './rules.ts';

export interface PenaltyCharge {
  label: string;
  basis: Penalty['basis'] | 'beyond-interest';
  amount: Decimal;
  /** How it was worked out, in words. */
  explanation: string;
}

export interface WithdrawalSimulation {
  depositId: string;
  currency: string;
  date: string;
  kind: 'full' | 'partial' | 'at-maturity';
  /** False when the contract doesn't allow it on that day; the figures then say what it would be if the bank agreed. */
  allowed: boolean;
  /** Why it isn't allowed, or why the request doesn't fit the contract. */
  refusals: string[];
  amount: Decimal;
  remaining: Decimal;
  /** On the amount withdrawn, after tax. */
  expectedInterest: Decimal;
  interestToDate: Decimal;
  recalculatedInterest: Decimal;
  interestReduction: Decimal;
  interestForfeited: Decimal;
  penalties: PenaltyCharge[];
  penaltyTotal: Decimal;
  financialImpact: Decimal;
  costNow: Decimal;
  /** Cash the withdrawal brings: amount + interest it pays − charges. */
  proceeds: Decimal;
  /** When the money arrives (after any notice). */
  availableOn: string;
  assumptions: string[];
  warnings: string[];
}

export interface WithdrawalRequest {
  date: string;
  /** Default: the whole deposit. */
  amount?: DecimalLike;
}

/**
 * The part of a deposit that a withdrawal of `amount` takes: the original amount and each top-up in proportion. The
 * whole deposit when `amount` is all of it.
 */
export function withdrawnPart(d: Deposit, amount: DecimalLike): Deposit {
  const share = dec(amount).div(principalOf(d));
  if (share.gte(1) && !d.withdrawals?.length) return d;
  // From what stays in after the recorded withdrawals, which are settled already.
  const k = share.gte(1) ? dec(1) : share;
  const [first, ...rest] = piecesOf(d);
  const { withdrawals: _, ...kept } = d;
  return {
    ...kept, principal: first.principal.times(k),
    ...(rest.length ? { topUps: rest.map((p) => ({ start: p.start, principal: p.principal.times(k), ratePct: p.ratePct })) } : {})
  };
}

/** The monetary charges a withdrawal of `amount` on `date` carries under `r`, each on its own basis. */
export function penaltiesFor(d: Deposit, r: Rules, date: string, amount: Decimal): PenaltyCharge[] {
  const held = monthsHeld(d.start, date);
  const maturity = maturityOf(d);
  const out: PenaltyCharge[] = [];
  for (const p of r.penalties ?? []) {
    if (p.untilMonths !== undefined && held >= p.untilMonths) continue;
    const when = p.untilMonths !== undefined ? ` (withdrawn within ${p.untilMonths} months)` : '';
    let charge: Decimal;
    let explanation: string;
    if (p.basis === 'fixed') {
      charge = dec(p.amount);
      explanation = `a fixed ${amountText(p.amount)} ${d.currency}${when}`;
    } else if (p.basis === 'withdrawn-pct') {
      charge = amount.times(p.pct).div(100);
      explanation = `${p.pct}% of the ${amountText(amount)} withdrawn${when}`;
    } else {
      const years = yearFraction(date, maturity, 'act365');
      charge = amount.times(p.bps).div(10_000).times(years);
      explanation = `${p.bps} basis points a year on ${amountText(amount)} for the ${years.times(365).toDecimalPlaces(0).toFixed()} days left${when}`;
    }
    out.push({ label: p.label ?? (p.basis === 'annualized-bps' ? 'Break cost' : 'Early withdrawal fee'), basis: p.basis, amount: roundTo(charge, roundingOf(r)), explanation });
  }
  return out;
}

/** Simulates taking `amount` (default all) out of the deposit on `date`. Changes nothing. */
export function simulateWithdrawal(d: Deposit, r: Rules, req: WithdrawalRequest): WithdrawalSimulation {
  const whole = principalOf(d);
  const amount = req.amount === undefined ? whole : dec(req.amount);
  const access = accessOf(r);
  const maturity = maturityOf(d);
  const refusals: string[] = [];
  const warnings: string[] = [];
  const atMaturity = req.date >= maturity;
  const kind = atMaturity ? 'at-maturity' : amount.lt(whole) ? 'partial' : 'full';

  if (!amount.isPositive() || amount.isZero()) refusals.push('The amount must be above 0.');
  if (amount.gt(whole)) refusals.push(`The deposit holds ${amountText(whole)} ${d.currency}.`);
  if (req.date < d.start) refusals.push(`The deposit starts on ${d.start}.`);
  if (!atMaturity) {
    if (access.early === 'not-allowed') refusals.push(`The contract allows no withdrawal before maturity (${maturity}).`);
    if (access.minHoldingDays && req.date < addDays(d.start, access.minHoldingDays))
      refusals.push(`No withdrawal in the first ${access.minHoldingDays} days (until ${addDays(d.start, access.minHoldingDays)}).`);
    if (kind === 'partial') {
      const pa = access.partial;
      if (!pa) refusals.push('Only the whole deposit can be withdrawn early.');
      else {
        if (pa.minAmount && amount.lt(dec(pa.minAmount))) refusals.push(`The smallest withdrawal is ${amountText(pa.minAmount)} ${d.currency}.`);
        if (pa.minRemaining && whole.minus(amount).lt(dec(pa.minRemaining))) refusals.push(`At least ${amountText(pa.minRemaining)} ${d.currency} must stay in.`);
        if (pa.increment && !amount.mod(dec(pa.increment)).isZero()) refusals.push(`Withdrawals go in steps of ${amountText(pa.increment)} ${d.currency}.`);
      }
    }
  }
  const valid = amount.isPositive() && !amount.isZero() && !amount.gt(whole) && req.date >= d.start;
  const part = valid ? withdrawnPart(d, amount) : d;
  const taken = valid ? amount : whole;
  const c = calculate(part, r, valid ? req.date : d.start);
  const expectedInterest = c.expected.net;
  const interestToDate = c.accrued.net;
  const early = atMaturity ? expectedInterest : c.earlyWithdrawal.net;
  const recalculatedInterest = early.isNegative() ? ZERO : early;
  const penalties = atMaturity ? [] : penaltiesFor(d, r, req.date, taken);
  if (early.isNegative())
    penalties.unshift({
      label: 'Interest penalty beyond the interest earned', basis: 'beyond-interest', amount: early.negated(),
      explanation: 'the early-withdrawal rule takes more interest than was earned; the rest comes out of the principal'
    });
  const penaltyTotal = sum(penalties.map((p) => p.amount));
  const interestReduction = expectedInterest.minus(recalculatedInterest);
  const interestForfeited = interestToDate.minus(recalculatedInterest);
  const notice = atMaturity ? 0 : access.noticeDays ?? 0;
  if (!atMaturity && access.early === 'not-allowed') warnings.push('Figures show what the early-withdrawal rule would pay if the bank agreed.');
  if (penaltyTotal.gt(recalculatedInterest) && !atMaturity) warnings.push('The charges are more than the interest it pays: some principal is lost.');
  if (kind === 'partial') warnings.push(`The other ${amountText(whole.minus(amount))} ${d.currency} stays in, on the same terms.`);
  return {
    depositId: d.id, currency: d.currency, date: req.date, kind, allowed: refusals.length === 0, refusals,
    amount: taken, remaining: whole.minus(taken),
    expectedInterest, interestToDate, recalculatedInterest, interestReduction, interestForfeited,
    penalties, penaltyTotal,
    financialImpact: interestReduction.plus(penaltyTotal),
    costNow: interestForfeited.plus(penaltyTotal),
    proceeds: taken.plus(recalculatedInterest).minus(penaltyTotal),
    availableOn: addDays(req.date, notice),
    assumptions: [
      ...c.assumptions.filter((a) => !a.startsWith('Expected and accrued')),
      'Interest amounts are after tax; charges are not taxed and are not interest.',
      ...(kind === 'partial' ? ['The early-withdrawal rule applies to the part withdrawn only.'] : []),
      ...(kind === 'partial' && d.topUps?.length ? ['A partial withdrawal is taken from the original amount and each top-up in proportion.'] : []),
      ...(notice ? [`The money arrives ${notice} days after notice.`] : [])
    ],
    warnings
  };
}

/**
 * Several possible withdrawals, cheapest first: allowed before refused, then by cost against the interest already
 * earned, then by the impact against holding to maturity. For choosing what to break (a later emergency planner).
 */
export function cheapestFirst(sims: WithdrawalSimulation[]): WithdrawalSimulation[] {
  return [...sims].sort((a, b) => Number(b.allowed) - Number(a.allowed) || a.costNow.cmp(b.costNow) || a.financialImpact.cmp(b.financialImpact));
}
