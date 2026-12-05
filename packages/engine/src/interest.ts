// Interest on a deposit: the payment schedule, what has accrued by a day, what is expected over the whole term, and
// what an early withdrawal would pay. Pure and deterministic: no clock, no I/O, no host application.
//
// Expected interest is what the contract pays if the deposit runs its term. Accrued interest is the share earned up to
// a day. Neither is money received: that is a transaction in the host application, which the engine never creates.
import { addMonths, daysBetween, isDate } from './dates.ts';
import { yearFraction, DAY_COUNTS } from './daycount.ts';
import { dec, roundTo, sum, ZERO, type Decimal, type DecimalLike } from './decimal.ts';
import { accessOf, PAYOUT_MONTHS, PER_YEAR, roundingOf, type Compounding, type Rules } from './rules.ts';

/** A fixed-term deposit contract, as the engine sees it. */
export interface Deposit {
  id: string;
  principal: DecimalLike;
  /** Nominal yearly rate, % (5.5 for 5.5%). */
  ratePct: DecimalLike;
  /** YYYY-MM-DD. */
  start: string;
  /** Whole months; maturity is `start` plus this many months (the month's last day when it has no such day). */
  months: number;
  /** ISO 4217 code of the principal and all its interest. */
  currency: string;
}

/** One interest payment the contract makes, before and after tax, with how it was worked out. */
export interface InterestPayment {
  depositId: string;
  /** The period this payment covers: from (exclusive) to `date` (inclusive). */
  from: string;
  date: string;
  days: number;
  yearFraction: Decimal;
  /** The interest before rounding. */
  exact: Decimal;
  /** Rounded by the rules' rounding. */
  gross: Decimal;
  tax: Decimal;
  net: Decimal;
  /** The payment at maturity. */
  final: boolean;
}

export interface Split {
  gross: Decimal;
  tax: Decimal;
  net: Decimal;
}

export interface CalculationResult {
  depositId: string;
  currency: string;
  principal: Decimal;
  ratePct: Decimal;
  /** The yearly yield once compounding is counted (APY); the rate itself for simple interest. */
  apyPct: Decimal;
  start: string;
  maturity: string;
  asOf: string;
  termDays: number;
  daysLeft: number;
  state: 'upcoming' | 'running' | 'matured';
  rules: Rules;
  /** All the interest of the term if it runs to maturity. */
  expected: Split;
  /** Interest earned up to `accrued.through` (asOf, held within the term), paid out already or not. */
  accrued: Split & { through: string };
  /**
   * The interest, after tax, a withdrawal of the whole deposit on `through` would pay by the early-withdrawal rule.
   * Below 0 when a penalty cuts into principal. `allowed` false: the contract allows no withdrawal before maturity
   * (the figure is what the rule would pay if the bank agreed). `noticeDays`: how long the money takes to come.
   */
  earlyWithdrawal: { through: string; net: Decimal; allowed: boolean; noticeDays: number };
  expectedMaturityAmount: Decimal;
  payments: InterestPayment[];
  /** The conventions and simplifications behind these numbers, in words. */
  assumptions: string[];
}

export class DepositError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DepositError';
  }
}

/** Throws a DepositError when the deposit cannot be calculated. */
export function checkDeposit(d: Deposit): void {
  const problems: string[] = [];
  if (!isDate(d.start)) problems.push(`start: not a date (${d.start})`);
  if (!(Number.isInteger(d.months) && d.months >= 1 && d.months <= 600)) problems.push(`months: whole months 1 to 600 (${d.months})`);
  try {
    if (!dec(d.principal).isPositive() || dec(d.principal).isZero()) problems.push('principal: above 0');
  } catch {
    problems.push(`principal: not a number (${String(d.principal)})`);
  }
  try {
    if (dec(d.ratePct).isNegative()) problems.push('rate: 0 or more');
  } catch {
    problems.push(`rate: not a number (${String(d.ratePct)})`);
  }
  if (problems.length) throw new DepositError(`Deposit ${d.id}: ${problems.join('; ')}`);
}

export const maturityOf = (d: Pick<Deposit, 'start' | 'months'>) => addMonths(d.start, d.months);

/** Interest on `principal` from a to b, before tax and not rounded. */
export function interestBetween(principal: DecimalLike, ratePct: DecimalLike, a: string, b: string, r: Rules): Decimal {
  const yf = yearFraction(a, b, r.dayCount);
  const rate = dec(ratePct).div(100);
  if (r.compounding === 'simple') return dec(principal).times(rate).times(yf);
  const n = PER_YEAR[r.compounding];
  if (n === undefined) throw new RangeError(`Compounding: ${String(r.compounding)}`);
  return dec(principal).times(rate.div(n).plus(1).pow(yf.times(n)).minus(1));
}

/** The yearly yield the rate gives once compounding is counted (what US banks quote as APY), %. */
export function apy(ratePct: DecimalLike, c: Compounding): Decimal {
  if (c === 'simple') return dec(ratePct);
  const n = PER_YEAR[c];
  return dec(ratePct).div(100).div(n).plus(1).pow(n).minus(1).times(100);
}

/** Gross interest split into tax withheld and net. Net is rounded; tax is what is left, so gross = tax + net exactly. */
function split(gross: Decimal, r: Rules): Split {
  const net = roundTo(gross.times(dec(100).minus(r.taxPct)).div(100), roundingOf(r));
  return { gross, tax: gross.minus(net), net };
}

/** Every payment the contract makes: one at maturity, or one per payout period (the last may be short). */
export function schedule(d: Deposit, r: Rules): InterestPayment[] {
  checkDeposit(d);
  const due = maturityOf(d);
  const dates: string[] = [];
  if (r.payout === 'maturity') dates.push(due);
  else {
    const step = PAYOUT_MONTHS[r.payout];
    if (step === undefined) throw new RangeError(`Payout: ${String(r.payout)}`);
    for (let k = step; ; k += step) {
      const day = addMonths(d.start, k);
      if (day >= due) break;
      dates.push(day);
    }
    dates.push(due);
  }
  let from = d.start;
  return dates.map((date) => {
    // Interest paid out each period is not compounded on; at maturity a compounding term pays all it has built up.
    const exact = interestBetween(d.principal, d.ratePct, from, date, r);
    const gross = roundTo(exact, roundingOf(r));
    const p: InterestPayment = {
      depositId: d.id, from, date, days: daysBetween(from, date), yearFraction: yearFraction(from, date, r.dayCount),
      exact, ...split(gross, r), final: date === due
    };
    from = date;
    return p;
  });
}

/** Whole months from `start` to `day`. */
export function monthsHeld(start: string, day: string): number {
  let n = 0;
  while (addMonths(start, n + 1) <= day) n++;
  return n;
}

/** Gross interest accrued from the start to `until`: payments already due, plus the running period, rounded. */
function accruedGross(d: Deposit, r: Rules, pays: InterestPayment[], until: string): Decimal {
  let earned = ZERO;
  let from = d.start;
  for (const p of pays) {
    if (p.date <= until) {
      earned = earned.plus(p.gross);
      from = p.date;
    }
  }
  if (from < until) earned = earned.plus(roundTo(interestBetween(d.principal, d.ratePct, from, until, r), roundingOf(r)));
  return earned;
}

const max0 = (x: Decimal) => (x.isNegative() ? ZERO : x);

/**
 * The interest, after tax, that withdrawing the whole deposit on `day` pays by its early-withdrawal rule. Rates
 * applied for the time held are simple interest on Actual/365, whatever the deposit's own day count. Below 0 when a
 * months-of-interest penalty is more than was earned (it cuts into principal); never taxed then.
 */
export function earlyWithdrawalNet(d: Deposit, day: string, r: Rules, accrued: Decimal): Decimal {
  const e = r.early;
  const principal = dec(d.principal);
  const rate = dec(d.ratePct);
  const simple = (ratePct: Decimal) => principal.times(max0(ratePct).div(100)).times(yearFraction(d.start, day, 'act365'));
  let gross: Decimal;
  if (e.kind === 'none') gross = ZERO;
  else if (e.kind === 'demand') gross = simple(dec(e.rate));
  else if (e.kind === 'fraction') gross = accrued.times(e.pct).div(100);
  else if (e.kind === 'ratePenalty') gross = simple(rate.minus(e.points));
  else if (e.kind === 'tiered') {
    const held = e.by === 'months' ? monthsHeld(d.start, day) : (100 * daysBetween(d.start, day)) / Math.max(1, daysBetween(d.start, maturityOf(d)));
    const step = [...e.steps].sort((a, b) => a.from - b.from).filter((x) => held >= x.from).at(-1);
    gross = step ? simple(rate.times(step.keepPct).div(100)) : simple(dec(e.floorRate));
  } else if (e.kind === 'penaltyMonths') {
    const n = e.byTerm?.slice().sort((a, b) => a.upToMonths - b.upToMonths).find((x) => d.months <= x.upToMonths)?.months ?? e.months;
    gross = accrued.minus(principal.times(rate.div(100)).times(n).div(12));
  } else throw new RangeError(`Early withdrawal rule: ${String((e as { kind: unknown }).kind)}`);
  // Tax is withheld from interest paid, not from a penalty; the net is rounded once.
  const net = gross.isPositive() && !gross.isZero() ? gross.times(dec(100).minus(r.taxPct)).div(100) : gross;
  return roundTo(net, roundingOf(r));
}

const EARLY_WORDS: Record<Rules['early']['kind'], string> = {
  none: 'pays no interest',
  demand: 'pays the demand rate, simple, for the time held',
  fraction: 'pays a share of the interest accrued',
  penaltyMonths: 'pays the interest accrued less a number of months of interest, which can cut into principal',
  ratePenalty: 'pays the contract rate less a penalty, simple, for the time held',
  tiered: 'pays a share of the contract rate, simple, by how long the deposit was held'
};

function assumptions(r: Rules): string[] {
  const rd = roundingOf(r);
  return [
    `Day count: ${DAY_COUNTS[r.dayCount]}.`,
    r.compounding === 'simple'
      ? 'Simple interest: no compounding.'
      : `Compounding ${r.compounding} (${PER_YEAR[r.compounding]} times a year), over fractional periods too.`,
    r.payout === 'maturity'
      ? 'Interest is paid once, at maturity.'
      : `Interest is paid ${r.payout}; paid-out interest is not compounded; the last period may be short.`,
    `Each payment is rounded to ${rd.decimals} decimal place(s), ${rd.mode}; accrued interest of a running period is rounded the same way.`,
    r.taxPct ? `Tax of ${r.taxPct}% is withheld from each payment; the net is rounded and the tax is the rest.` : 'No tax is withheld.',
    accessOf(r).early === 'not-allowed'
      ? `No withdrawal before maturity; if the bank agreed, it ${EARLY_WORDS[r.early.kind]}.`
      : `Withdrawing early ${EARLY_WORDS[r.early.kind]}${r.early.kind === 'fraction' || r.early.kind === 'penaltyMonths' ? '' : ' (Actual/365)'}${accessOf(r).noticeDays ? `, paid out ${accessOf(r).noticeDays} days after notice` : ''}.`,
    'Expected and accrued interest are projections from the contract, not money received.'
  ];
}

/** Everything about a deposit's interest as of a day. Does not change the deposit or anything else. */
export function calculate(d: Deposit, r: Rules, asOf: string): CalculationResult {
  if (!isDate(asOf)) throw new DepositError(`asOf: not a date (${asOf})`);
  const payments = schedule(d, r);
  const maturity = maturityOf(d);
  const through = asOf < d.start ? d.start : asOf > maturity ? maturity : asOf;
  const accrued = split(accruedGross(d, r, payments, through), r);
  const expected: Split = {
    gross: sum(payments.map((p) => p.gross)),
    tax: sum(payments.map((p) => p.tax)),
    net: sum(payments.map((p) => p.net))
  };
  return {
    depositId: d.id,
    currency: d.currency,
    principal: dec(d.principal),
    ratePct: dec(d.ratePct),
    apyPct: apy(d.ratePct, r.compounding),
    start: d.start,
    maturity,
    asOf,
    termDays: daysBetween(d.start, maturity),
    daysLeft: Math.max(0, daysBetween(asOf, maturity)),
    state: asOf < d.start ? 'upcoming' : asOf < maturity ? 'running' : 'matured',
    rules: r,
    expected,
    accrued: { ...accrued, through },
    earlyWithdrawal: {
      through, net: earlyWithdrawalNet(d, through, r, accrued.gross), allowed: accessOf(r).early === 'allowed', noticeDays: accessOf(r).noticeDays ?? 0
    },
    expectedMaturityAmount: dec(d.principal).plus(expected.net),
    payments,
    assumptions: assumptions(r)
  };
}
