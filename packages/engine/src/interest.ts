// Interest on a deposit: the payment schedule, what has accrued by a day, what is expected over the whole term, and
// what an early withdrawal would pay. Pure and deterministic: no clock, no I/O, no host application.
//
// Expected interest is what the contract pays if the deposit runs its term. Accrued interest is the share earned up to
// a day. Neither is money received: that is a transaction in the host application, which the engine never creates.
import { addMonths, daysBetween, isDate } from './dates.ts';
import { yearFraction, DAY_COUNTS } from './daycount.ts';
import { dec, roundTo, sum, ZERO, type Decimal, type DecimalLike } from './decimal.ts';
import { accessOf, PAYOUT_MONTHS, PER_YEAR, resolveEarly, roundingOf, type Compounding, type Rules } from './rules.ts';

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
  /**
   * Money added during the term, each from its own day (after `start`, before maturity). A top-up earns interest at its
   * own rate (the deposit's when absent), matures with the deposit, and is paid on the deposit's payment dates.
   */
  topUps?: TopUp[];
  /**
   * Principal taken out during the term, each on its day (after `start`, before maturity). A withdrawal takes from the
   * original amount and each top-up already in, in proportion. What stays earns as before, as if it had always been
   * that size; the part taken out is settled on its day by the early-withdrawal rule (`WithdrawalSettlement`).
   */
  withdrawals?: Withdrawal[];
}

export interface Withdrawal {
  /** YYYY-MM-DD: the day the money was taken out. */
  date: string;
  /** The principal taken out. */
  principal: DecimalLike;
}

export interface TopUp {
  /** YYYY-MM-DD: the day the money was added. */
  start: string;
  principal: DecimalLike;
  /** Nominal yearly rate, %; the deposit's when absent. */
  ratePct?: DecimalLike;
}

/** One part of a deposit, calculated on its own: the original amount, or a top-up. */
export interface Piece {
  /** What stays in to maturity, after every withdrawal. */
  principal: Decimal;
  /** What withdrawals took out of this piece, each on its day; in date order. Empty without withdrawals. */
  slices: Slice[];
  ratePct: Decimal;
  start: string;
  /** The deposit's maturity: every piece matures with it. */
  maturity: string;
}

/** The share of one withdrawal taken from one piece. */
export interface Slice {
  principal: Decimal;
  /** The withdrawal's day. */
  date: string;
  /** The withdrawal it belongs to: its index in date order. */
  withdrawal: number;
}

/**
 * What a recorded withdrawal settles on its day. The part taken out is paid what the early-withdrawal rule pays it for
 * all the time it was held; interest it already received in the deposit's payments is counted against that.
 */
export interface WithdrawalSettlement {
  date: string;
  principal: Decimal;
  /** What the early-withdrawal rule pays the part for the time it was held, after tax (below 0 when a penalty cuts into principal). */
  ruleNet: Decimal;
  /** Interest the part already received in the deposit's payments up to that day, after tax. */
  paidNet: Decimal;
  /** Interest settled on the day: ruleNet − paidNet. Below 0 when the rule takes back interest paid, or principal. */
  net: Decimal;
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
  /** With every top-up, less every withdrawal: what stays in to maturity. */
  principal: Decimal;
  /** The deposit's own rate; a top-up may have another. */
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
  /** What each recorded withdrawal settles on its day, in date order. Not part of `expected` or `accrued`. */
  withdrawals: WithdrawalSettlement[];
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
  if (!problems.length) {
    const due = maturityOf(d);
    (d.topUps ?? []).forEach((u, i) => {
      const at = `topUps[${i}]`;
      if (!isDate(u.start)) problems.push(`${at}.start: not a date (${u.start})`);
      else if (!(u.start > d.start && u.start < due)) problems.push(`${at}.start: after the start (${d.start}) and before maturity (${due})`);
      try {
        if (!dec(u.principal).isPositive() || dec(u.principal).isZero()) problems.push(`${at}.principal: above 0`);
      } catch {
        problems.push(`${at}.principal: not a number (${String(u.principal)})`);
      }
      try {
        if (u.ratePct !== undefined && dec(u.ratePct).isNegative()) problems.push(`${at}.rate: 0 or more`);
      } catch {
        problems.push(`${at}.rate: not a number (${String(u.ratePct)})`);
      }
    });
  }
  if (!problems.length) {
    const due = maturityOf(d);
    // Each withdrawal is checked against what is in on its day: the pieces already started, less earlier withdrawals.
    const ins = [{ start: d.start, principal: dec(d.principal) }, ...(d.topUps ?? []).map((u) => ({ start: u.start, principal: dec(u.principal) }))];
    let out = ZERO;
    withdrawalsOf(d).forEach(({ w, i }) => {
      const at = `withdrawals[${i}]`;
      if (!isDate(w.date)) return problems.push(`${at}.date: not a date (${w.date})`);
      if (!(w.date > d.start && w.date < due)) return problems.push(`${at}.date: after the start (${d.start}) and before maturity (${due})`);
      let amount: Decimal;
      try {
        amount = dec(w.principal);
      } catch {
        return problems.push(`${at}.principal: not a number (${String(w.principal)})`);
      }
      if (!amount.isPositive() || amount.isZero()) return problems.push(`${at}.principal: above 0`);
      const inOnDay = sum(ins.filter((x) => x.start < w.date).map((x) => x.principal)).minus(out);
      // Taking out everything closes the deposit: that is not a withdrawal during the term.
      if (!amount.lt(inOnDay)) return problems.push(`${at}.principal: less than what is in on ${w.date} (${inOnDay.toString()})`);
      out = out.plus(amount);
    });
  }
  if (problems.length) throw new DepositError(`Deposit ${d.id}: ${problems.join('; ')}`);
}

export const maturityOf = (d: Pick<Deposit, 'start' | 'months'>) => addMonths(d.start, d.months);

/** The withdrawals in date order (stable for the same day), each with its index as given. */
const withdrawalsOf = (d: Deposit) =>
  (d.withdrawals ?? []).map((w, i) => ({ w, i })).sort((a, b) => (a.w.date < b.w.date ? -1 : a.w.date > b.w.date ? 1 : a.i - b.i));

/**
 * The deposit's parts: the original amount first, then each top-up by date. Each withdrawal takes from the pieces in
 * by its day (started before it), in proportion to what each still holds; the last takes the rest, so the slices add
 * up to the withdrawal exactly.
 */
export function piecesOf(d: Deposit): Piece[] {
  const maturity = maturityOf(d);
  const rate = dec(d.ratePct);
  const pieces: Piece[] = [
    { principal: dec(d.principal), slices: [], ratePct: rate, start: d.start, maturity },
    ...[...(d.topUps ?? [])].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
      .map((u) => ({ principal: dec(u.principal), slices: [], ratePct: u.ratePct === undefined ? rate : dec(u.ratePct), start: u.start, maturity }))
  ];
  withdrawalsOf(d).forEach(({ w }, k) => {
    const from = pieces.filter((p) => p.start < w.date && p.principal.isPositive());
    const inNow = sum(from.map((p) => p.principal));
    const amount = dec(w.principal);
    let left = amount;
    from.forEach((p, j) => {
      const take = j === from.length - 1 ? left : p.principal.times(amount).div(inNow);
      left = left.minus(take);
      p.principal = p.principal.minus(take);
      p.slices.push({ principal: take, date: w.date, withdrawal: k });
    });
  });
  return pieces;
}

/** The principal with every top-up, less every withdrawal: what stays in to maturity. */
export const principalOf = (d: Deposit): Decimal => sum(piecesOf(d).map((p) => p.principal));

/**
 * Interest of all the pieces from a to b (each from its own start), before tax and not rounded. A piece counts what
 * stays in, plus the slices still in on b: taken out after b, or on b itself when `onB` is 'in' (a payment on the
 * withdrawal's day is still on the whole amount; interest running on that day is not).
 */
function piecesBetween(pieces: Piece[], a: string, b: string, r: Rules, onB: 'in' | 'out'): Decimal {
  return sum(pieces.map((p) => {
    const from = p.start > a ? p.start : a;
    if (!(from < b)) return ZERO;
    const held = p.principal.plus(sum(p.slices.filter((s) => s.date > b || (onB === 'in' && s.date === b)).map((s) => s.principal)));
    return held.isZero() ? ZERO : interestBetween(held, p.ratePct, from, b, r);
  }));
}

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
  return paymentsOf(d, r);
}

/** The schedule without checking the deposit again: for a withdrawal's part, built from a deposit already checked. */
function paymentsOf(d: Deposit, r: Rules): InterestPayment[] {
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
  const pieces = piecesOf(d);
  let from = d.start;
  return dates.map((date) => {
    // Interest paid out each period is not compounded on; at maturity a compounding term pays all it has built up.
    // A top-up earns from its own day; the payment is one amount, rounded once.
    const exact = piecesBetween(pieces, from, date, r, 'in');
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
  if (from < until) earned = earned.plus(roundTo(piecesBetween(piecesOf(d), from, until, r, 'out'), roundingOf(r)));
  return earned;
}

const max0 = (x: Decimal) => (x.isNegative() ? ZERO : x);

/**
 * The interest, after tax, that withdrawing the whole deposit on `day` pays by its early-withdrawal rule. Rates
 * applied for the time held are simple interest on Actual/365, whatever the deposit's own day count. Below 0 when a
 * months-of-interest penalty is more than was earned (it cuts into principal); never taxed then.
 */
export function earlyWithdrawalNet(d: Deposit, day: string, r: Rules, accrued: Decimal): Decimal {
  const e = resolveEarly(r.early);
  // Each piece (the original amount, each top-up) is held from its own day; a piece added after `day` gets nothing.
  const pieces = piecesOf(d).filter((p) => p.start < day);
  const simple = (p: Piece, ratePct: Decimal) => p.principal.times(max0(ratePct).div(100)).times(yearFraction(p.start, day, 'act365'));
  let gross: Decimal;
  if (e.kind === 'fraction') gross = accrued.times(e.pct).div(100);
  else if (e.kind === 'ratePenalty') gross = sum(pieces.map((p) => simple(p, p.ratePct.minus(e.points))));
  else if (e.kind === 'tiered') {
    const steps = [...e.steps].sort((a, b) => a.from - b.from);
    gross = sum(pieces.map((p) => {
      const held = e.by === 'months' ? monthsHeld(p.start, day) : (100 * daysBetween(p.start, day)) / Math.max(1, daysBetween(p.start, p.maturity));
      const step = steps.filter((x) => held >= x.from).at(-1);
      return step ? simple(p, p.ratePct.times(step.keepPct).div(100)) : simple(p, dec(e.floorRate));
    }));
  } else if (e.kind === 'penaltyMonths') {
    const n = e.byTerm?.slice().sort((a, b) => a.upToMonths - b.upToMonths).find((x) => d.months <= x.upToMonths)?.months ?? e.months;
    gross = accrued.minus(sum(pieces.map((p) => p.principal.times(p.ratePct.div(100)).times(n).div(12))));
  } else throw new RangeError(`Early withdrawal rule: ${String((e as { kind: unknown }).kind)}`);
  // Tax is withheld from interest paid, not from a penalty; the net is rounded once.
  const net = gross.isPositive() && !gross.isZero() ? gross.times(dec(100).minus(r.taxPct)).div(100) : gross;
  return roundTo(net, roundingOf(r));
}

/**
 * What each recorded withdrawal settles on its day. The part taken out (its slice of each piece) is calculated as a
 * deposit of its own, with the deposit's start, term and rules: the early-withdrawal rule's interest for the time it
 * was held, less what it already received in payments up to that day.
 */
export function settlementsOf(d: Deposit, r: Rules): WithdrawalSettlement[] {
  checkDeposit(d);
  if (!d.withdrawals?.length) return [];
  const pieces = piecesOf(d);
  return withdrawalsOf(d).map(({ w }, k) => {
    const [first, ...rest] = pieces.map((p) => ({ p, s: p.slices.find((x) => x.withdrawal === k) }));
    // A top-up added after the day has no slice; the original amount always has one (a withdrawal leaves some in).
    const part: Deposit = {
      id: `${d.id}~w${k}`, currency: d.currency, start: d.start, months: d.months, ratePct: first.p.ratePct,
      principal: first.s?.principal ?? ZERO,
      topUps: rest.filter((x) => x.s).map((x) => ({ start: x.p.start, principal: x.s!.principal, ratePct: x.p.ratePct }))
    };
    const pays = paymentsOf(part, r);
    const ruleNet = earlyWithdrawalNet(part, w.date, r, accruedGross(part, r, pays, w.date));
    const paidNet = sum(pays.filter((p) => p.date <= w.date).map((p) => p.net));
    return { date: w.date, principal: dec(w.principal), ruleNet, paidNet, net: ruleNet.minus(paidNet) };
  });
}

const EARLY_WORDS: Record<Rules['early']['kind'], string> = {
  none: 'pays no interest',
  demand: 'pays the demand rate, simple, for the time held',
  fraction: 'pays a share of the interest accrued',
  penaltyMonths: 'pays the interest accrued less a number of months of interest, which can cut into principal',
  ratePenalty: 'pays the contract rate less a penalty, simple, for the time held',
  tiered: 'pays a share of the contract rate, simple, by how long the deposit was held'
};

function assumptions(r: Rules, topUps = false, withdrawals = false): string[] {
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
    ...(topUps
      ? ['Each top-up earns interest from the day it was added, at its own rate, matures with the deposit, and is paid on the deposit\'s payment dates; each payment is one amount, rounded once.']
      : []),
    ...(withdrawals
      ? ['A withdrawal takes from the original amount and each top-up in proportion. What stays in earns as before; the part taken out gets what the early-withdrawal rule pays for the time it was held, less interest it already received. Charges are not included.']
      : []),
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
    principal: principalOf(d),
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
    expectedMaturityAmount: principalOf(d).plus(expected.net),
    payments,
    withdrawals: settlementsOf(d, r),
    assumptions: assumptions(r, Boolean(d.topUps?.length), Boolean(d.withdrawals?.length))
  };
}
