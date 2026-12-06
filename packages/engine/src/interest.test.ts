// The interest calculation (interest.ts). The figures marked "golden" are the results of add-on version 0.2, kept as
// fixed expectations: the move to exact decimals had to leave them unchanged.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  apy, calculate, dec, resolveEarly, DepositError, earlyWithdrawalNet, interestBetween, maturityOf, monthsHeld, schedule, snapshotOf, validateRule,
  type Deposit, type RuleDefinition, type Rules
} from './index.ts';

const VN: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.1 } };
const d: Deposit = { id: 'd1', principal: 100_000_000, ratePct: 5.5, start: '2026-06-01', months: 12, currency: 'VND' };
const n = (x: { toNumber(): number }) => x.toNumber();

test('simple interest, golden: 100M VND at 5.5% earns 2,817,808 by day 187 and 5,500,000 at maturity', () => {
  const c = calculate(d, VN, '2026-12-05');
  assert.equal(n(c.accrued.gross), 2_817_808);
  assert.equal(n(c.expected.gross), 5_500_000);
  assert.equal(n(c.expectedMaturityAmount), 105_500_000);
  assert.equal(c.daysLeft, 178);
  assert.equal(c.termDays, 365);
  assert.equal(c.state, 'running');
  assert.equal(n(c.earlyWithdrawal.net), 51_233, 'the 0.1% demand rate for 187 days');
  assert.equal(c.currency, 'VND');
  assert.ok(c.assumptions.some((a) => a.includes('Actual/365')));
});

test('compounding, golden: APY, and a US CD compounding daily earns more than the same rate simple', () => {
  assert.equal(n(apy(5, 'simple')), 5);
  assert.equal(apy(5, 'daily').toFixed(3), '5.127');
  assert.equal(apy(5, 'monthly').toFixed(3), '5.116');
  const us: Rules = { ...VN, compounding: 'daily', early: { kind: 'none' } };
  const cd: Deposit = { id: 'cd', principal: 10_000, ratePct: 5, start: '2026-01-01', months: 12, currency: 'USD' };
  assert.equal(n(calculate(cd, us, '2027-01-01').expected.gross), 513);
  assert.equal(n(interestBetween(10_000, 5, '2026-01-01', '2027-01-01', VN)), 500);
  const cents = calculate(cd, { ...us, rounding: { decimals: 2, mode: 'half-up' } }, '2027-01-01');
  assert.equal(cents.expected.gross.toString(), '512.67', 'to the cent when asked');
});

test('tax, golden: Japan withholds 20.315%; gross = tax + net exactly', () => {
  const jp: Rules = { ...VN, taxPct: 20.315 };
  const c = calculate({ ...d, principal: 1_000_000, ratePct: 0.5, start: '2026-04-01' }, jp, '2027-04-01');
  assert.equal(n(c.expected.gross), 5_000);
  assert.equal(n(c.expected.net), 3_984);
  assert.equal(n(c.expected.tax), 1_016);
  assert.equal(c.state, 'matured');
});

test('early withdrawal, golden: a share, none, and a months-of-interest penalty that can cut principal', () => {
  const at = (early: Rules['early'], day: string) => n(calculate(d, { ...VN, early }, day).earlyWithdrawal.net);
  assert.equal(at({ kind: 'fraction', pct: 80 }, '2026-12-05'), 2_254_246);
  assert.equal(at({ kind: 'none' }, '2026-12-05'), 0);
  assert.equal(at({ kind: 'penaltyMonths', months: 3 }, '2026-12-05'), 1_442_808);
  assert.equal(at({ kind: 'penaltyMonths', months: 3 }, '2026-07-01'), -922_945, 'a month in: the penalty is more than was earned');
  assert.equal(n(earlyWithdrawalNet(d, '2026-12-05', { ...VN, taxPct: 10, early: { kind: 'penaltyMonths', months: 12 } }, dec(2_817_808))), -2_682_192,
    'a penalty is not taxed');
  assert.equal(monthsHeld('2026-01-31', '2026-02-28'), 1);
});

test('periodic payouts, golden: one per period, last at maturity, none compounded, each rounded', () => {
  const q: Rules = { ...VN, payout: 'quarterly' };
  const s = schedule(d, q);
  assert.deepEqual(s.map((p) => p.date), ['2026-09-01', '2026-12-01', '2027-03-01', '2027-06-01']);
  assert.deepEqual(s.map((p) => p.days), [92, 91, 90, 92]);
  assert.equal(s.reduce((t, p) => t + n(p.gross), 0), 5_499_999, 'per-period rounding');
  assert.ok(s.at(-1)!.final && !s[0].final);
  assert.equal(s[0].from, '2026-06-01');
  assert.equal(n(calculate(d, q, '2026-12-05').accrued.gross), 2_817_808, 'two payments (1,386,301 + 1,371,233) plus four days (60,274)');
  assert.equal(schedule({ ...d, months: 13 }, q).at(-1)!.date, '2027-07-01', 'a 13-month term ends with a one-month period');
});

test('edge cases: zero rate, a one-month and a 50-year term, before the start, after maturity', () => {
  assert.equal(n(calculate({ ...d, ratePct: 0 }, VN, '2026-12-05').expected.gross), 0);
  assert.equal(maturityOf({ start: '2026-01-31', months: 1 }), '2026-02-28');
  assert.equal(n(calculate({ ...d, months: 1 }, VN, '2026-07-01').expected.gross), 452_055);
  assert.equal(schedule({ ...d, months: 600 }, { ...VN, payout: 'annual' }).length, 50);
  const before = calculate(d, VN, '2026-01-01');
  assert.equal(before.state, 'upcoming');
  assert.equal(n(before.accrued.gross), 0);
  assert.equal(before.accrued.through, '2026-06-01');
  const after = calculate(d, VN, '2030-01-01');
  assert.equal(n(after.accrued.gross), 5_500_000);
  assert.equal(after.daysLeft, 0);
});

test('invalid input is refused, not guessed', () => {
  assert.throws(() => calculate({ ...d, start: '2026-02-30' }, VN, '2026-12-05'), DepositError);
  assert.throws(() => calculate({ ...d, months: 0 }, VN, '2026-12-05'), DepositError);
  assert.throws(() => calculate({ ...d, months: 1.5 }, VN, '2026-12-05'), DepositError);
  assert.throws(() => calculate({ ...d, principal: -1 }, VN, '2026-12-05'), DepositError);
  assert.throws(() => calculate({ ...d, principal: 'abc' }, VN, '2026-12-05'), DepositError);
  assert.throws(() => calculate({ ...d, ratePct: -1 }, VN, '2026-12-05'), DepositError);
  assert.throws(() => calculate(d, VN, 'today'), DepositError);
  assert.throws(() => calculate(d, { ...VN, dayCount: 'act/366' as Rules['dayCount'] }, '2026-12-05'), RangeError);
  assert.throws(() => calculate(d, { ...VN, compounding: 'hourly' as Rules['compounding'] }, '2026-12-05'), RangeError);
});

test('invariant: calculating never changes the deposit or its rules', () => {
  const frozen = Object.freeze({ ...d });
  const rules = Object.freeze({ ...VN, early: Object.freeze({ ...VN.early }) });
  const before = JSON.stringify([frozen, rules]);
  calculate(frozen, rules, '2026-12-05');
  schedule(frozen, rules);
  assert.equal(JSON.stringify([frozen, rules]), before);
});

test('breakdown: each payment shows its period and exact interest before rounding', () => {
  const [p] = schedule(d, VN);
  assert.equal(p.days, 365);
  assert.equal(n(p.yearFraction), 1);
  assert.equal(p.exact.toString(), '5500000');
  const c = calculate({ ...d, months: 1 }, VN, '2026-07-01');
  assert.equal(c.payments[0].exact.toFixed(4), '452054.7945');
  assert.equal(n(c.payments[0].gross), 452_055);
});

test('zero principal is refused; a zero rate earns exactly nothing in every method', () => {
  assert.throws(() => calculate({ ...d, principal: 0 }, VN, '2026-12-05'), /principal: above 0/);
  for (const compounding of ['simple', 'daily', 'monthly', 'annual'] as const) {
    const c = calculate({ ...d, ratePct: 0 }, { ...VN, compounding, payout: 'quarterly' }, '2026-12-05');
    assert.equal(c.expected.gross.toString(), '0', compounding);
    assert.equal(c.accrued.gross.toString(), '0', compounding);
    assert.equal(c.expectedMaturityAmount.toString(), '100000000', compounding);
  }
});

test('leap years: a 12-month term over 29 February has 366 days and, on Actual/365, earns 366/365 of the rate', () => {
  const leap = calculate({ ...d, start: '2027-06-01' }, VN, '2028-06-01');
  assert.equal(leap.termDays, 366);
  assert.equal(leap.expected.gross.toString(), '5515068', '100,000,000 × 5.5% × 366/365 = 5,515,068.49…, rounded');
  assert.equal(calculate({ ...d, start: '2027-06-01' }, { ...VN, dayCount: '30/360' }, '2028-06-01').expected.gross.toString(), '5500000');
  assert.equal(maturityOf({ start: '2028-02-29', months: 12 }), '2029-02-28', 'a term from a leap day ends on 28 February');
});

test('date boundaries: interest accrues from the start (exclusive) to the day (inclusive); nothing on the start day', () => {
  const on = (asOf: string) => calculate(d, VN, asOf).accrued.gross.toString();
  assert.equal(on('2026-05-31'), '0', 'before the start');
  assert.equal(on('2026-06-01'), '0', 'the start day itself');
  assert.equal(on('2026-06-02'), '15068', 'one day: 100,000,000 × 5.5% / 365 = 15,068.49…');
  assert.equal(on('2027-06-01'), '5500000', 'maturity day: everything');
  assert.equal(calculate(d, VN, '2027-05-31').state, 'running');
  assert.equal(calculate(d, VN, '2027-06-01').state, 'matured', 'matured on the maturity day');
  assert.equal(calculate(d, VN, '2026-06-01').state, 'running', 'running from the start day');
});

test('compounding periods: one year at 6% gives the APY of each frequency; more frequent compounding earns more', () => {
  const one = (compounding: Rules['compounding']) =>
    calculate({ ...d, principal: '1000000', ratePct: '6', start: '2026-01-01' }, { ...VN, compounding }, '2027-01-01').expected.gross.toString();
  assert.deepEqual(['simple', 'annual', 'semiannual', 'quarterly', 'monthly', 'daily'].map((c) => one(c as Rules['compounding'])),
    ['60000', '60000', '60900', '61364', '61678', '61831']);
  // Over a fractional period, compounding uses the fractional exponent: (1 + r/n)^(n·t) − 1.
  assert.equal(interestBetween(1_000_000, 6, '2026-01-01', '2026-07-02', { ...VN, compounding: 'annual' }).toFixed(2), '29480.84', '1,000,000 × (1.06^(182/365) − 1)');
});

test('periodic payout with compounding: interest compounds within each period, never across a paid period', () => {
  const r: Rules = { ...VN, compounding: 'monthly', payout: 'quarterly' };
  const pays = schedule({ ...d, principal: '1200000', ratePct: '12', start: '2026-01-01' }, r);
  assert.equal(pays.length, 4);
  // Each quarter earns on the same principal: three months of monthly compounding over the quarter's Actual/365 fraction.
  assert.equal(pays[0].exact.toFixed(4), interestBetween('1200000', '12', '2026-01-01', '2026-04-01', r).toFixed(4));
  assert.ok(pays.every((p) => p.gross.lt(37_000) && p.gross.gt(34_000)), 'no quarter earns on an earlier quarter’s interest');
});

test('tax and rounding: net is rounded, tax is the remainder; cents when the rule says so', () => {
  const cents: Rules = { ...VN, taxPct: 15, rounding: { decimals: 2, mode: 'half-even' } };
  const c = calculate({ ...d, principal: '10000', ratePct: '3.33', currency: 'EUR' }, cents, '2027-06-01');
  assert.equal(c.expected.gross.toString(), '333');
  assert.equal(c.expected.net.toString(), '283.05');
  assert.equal(c.expected.tax.toString(), '49.95');
  assert.equal(c.expected.gross.toString(), c.expected.tax.plus(c.expected.net).toString(), 'gross = tax + net exactly');
  const all = calculate(d, { ...VN, taxPct: 100 }, '2027-06-01');
  assert.equal(all.expected.net.toString(), '0', '100% tax leaves nothing');
});

test('early withdrawal kinds: tiered by months and by share of the term, and the rate less a penalty', () => {
  const at = (early: Rules['early'], day: string) => calculate(d, { ...VN, early }, day).earlyWithdrawal.net.toString();
  const months: Rules['early'] = { kind: 'tiered', by: 'months', floorRate: 0.1, steps: [{ from: 6, keepPct: 50 }, { from: 9, keepPct: 70 }] };
  assert.equal(at(months, '2026-11-30'), '49863', 'under 6 months: the floor rate (0.1%) for 182 days');
  assert.equal(at(months, '2026-12-05'), '1408904', '6 months held: 50% of 5.5% for 187 days');
  assert.equal(at(months, '2027-03-01'), '2879589', '9 months held: 70% of 5.5% for 273 days');
  const share: Rules['early'] = { kind: 'tiered', by: 'share', floorRate: 0, steps: [{ from: 50, keepPct: 80 }] };
  assert.equal(at(share, '2026-11-30'), '0', 'under half the term: the floor rate, 0');
  assert.equal(at(share, '2026-12-05'), '2254247', 'half the term or more: 80% of the rate');
  assert.equal(at({ kind: 'ratePenalty', points: 1 }, '2026-12-05'), '2305479', '5.5% − 1 point = 4.5% for 187 days');
  assert.equal(at({ kind: 'ratePenalty', points: 9 }, '2026-12-05'), '0', 'a penalty above the rate pays 0, not a negative rate');
});

test('invariant: a rule snapshot keeps its figures when the rule definition changes later', () => {
  const def: RuleDefinition = {
    id: 'example-rule', version: 1, name: 'Example', status: 'generic',
    calculation: { method: 'simple-interest', dayCount: 'act365', payout: 'maturity' },
    tax: { withheldPct: 0 }, rounding: { decimals: 0, mode: 'half-up' }, earlyWithdrawal: { kind: 'demand', rate: 0.1 }
  };
  assert.ok(validateRule(def).ok);
  const snap = snapshotOf(def);
  const before = calculate(d, snap.rules, '2026-12-05');
  def.calculation.dayCount = 'act360';
  def.earlyWithdrawal = { kind: 'none' };
  const after = calculate(d, snap.rules, '2026-12-05');
  assert.equal(after.accrued.gross.toString(), before.accrued.gross.toString());
  assert.equal(after.earlyWithdrawal.net.toString(), before.earlyWithdrawal.net.toString());
  assert.deepEqual([snap.ruleId, snap.ruleVersion], ['example-rule', 1]);
});

test('demand and none are shorthand: the same figures as tiered with no steps, on any day and tax', () => {
  const days = ['2026-06-01', '2026-06-02', '2026-07-01', '2026-09-15', '2026-12-05', '2027-05-31'];
  const tiered = (floorRate: number): Rules['early'] => ({ kind: 'tiered', by: 'months', floorRate, steps: [] });
  const pairs: [Rules['early'], Rules['early']][] = [
    [{ kind: 'demand', rate: 0.1 }, tiered(0.1)], [{ kind: 'demand', rate: 3.65 }, tiered(3.65)], [{ kind: 'none' }, tiered(0)]
  ];
  for (const [short, long] of pairs)
    for (const taxPct of [0, 20.315])
      for (const day of days)
        assert.equal(calculate(d, { ...VN, taxPct, early: short }, day).earlyWithdrawal.net.toString(),
          calculate(d, { ...VN, taxPct, early: long }, day).earlyWithdrawal.net.toString(), `${JSON.stringify(short)} ${taxPct}% ${day}`);
  assert.deepEqual(resolveEarly({ kind: 'demand', rate: 0.5 }), tiered(0.5));
  assert.deepEqual(resolveEarly({ kind: 'none' }), tiered(0));
  assert.deepEqual(resolveEarly({ kind: 'fraction', pct: 80 }), { kind: 'fraction', pct: 80 }, 'other kinds pass through');
});
