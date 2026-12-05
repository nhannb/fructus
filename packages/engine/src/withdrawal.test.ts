import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cheapestFirst, simulateWithdrawal, validateRule, findRule, type Deposit, type Rules } from './index.ts';

const d: Deposit = { id: 'd', principal: '100000000', ratePct: '5.5', start: '2026-06-01', months: 12, currency: 'VND' };
// 3.65% a year is exactly 10,000 VND a day on 100M: 100 days earn 1,000,000.
const R: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 3.65 },
  penalties: [{ basis: 'fixed', amount: '500000', label: 'Break fee' }] };
const day100 = '2026-09-09';
const s = (x: { toString(): string }) => x.toString();

test('the worked example: interest reduction and the penalty are separate; their sum is the impact', () => {
  const w = simulateWithdrawal(d, R, { date: day100 });
  assert.equal(w.kind, 'full');
  assert.equal(w.allowed, true);
  assert.equal(s(w.expectedInterest), '5500000');
  assert.equal(s(w.recalculatedInterest), '1000000');
  assert.equal(s(w.interestReduction), '4500000');
  assert.deepEqual(w.penalties.map((p) => [p.label, s(p.amount), p.basis]), [['Break fee', '500000', 'fixed']]);
  assert.equal(s(w.financialImpact), '5000000');
  assert.equal(s(w.interestToDate), '1506849', '100 days at 5.5%');
  assert.equal(s(w.costNow), String(1_506_849 - 1_000_000 + 500_000));
  assert.equal(s(w.proceeds), '100500000', 'principal + 1,000,000 interest − 500,000 fee');
});

test('invariant: a simulation changes nothing, and a penalty is never negative interest', () => {
  const dep = Object.freeze({ ...d });
  const rules = Object.freeze(structuredClone(R));
  const before = JSON.stringify([dep, rules]);
  const w = simulateWithdrawal(dep, rules, { date: day100 });
  assert.equal(JSON.stringify([dep, rules]), before);
  assert.ok(!w.recalculatedInterest.isNegative());
  const cd = simulateWithdrawal(d, { ...R, penalties: [], early: { kind: 'penaltyMonths', months: 12 } }, { date: '2026-07-01' });
  assert.equal(s(cd.recalculatedInterest), '0', 'twelve months of interest is more than was earned...');
  assert.equal(cd.penalties[0].basis, 'beyond-interest', '...and the rest is a charge on principal, not negative interest');
  assert.equal(s(cd.penalties[0].amount), String(5_500_000 - 452_055));
  assert.ok(cd.warnings.some((x) => /principal is lost/.test(x)));
});

test('charges: percentage of the amount, break cost by time left, only within their window', () => {
  const rules: Rules = { ...R, penalties: [
    { basis: 'withdrawn-pct', pct: 1 },
    { basis: 'annualized-bps', bps: 100, label: 'Break cost' },
    { basis: 'fixed', amount: '200000', untilMonths: 3 }
  ] };
  const w = simulateWithdrawal(d, rules, { date: '2026-12-01' });
  const by = new Map(w.penalties.map((p) => [p.basis, s(p.amount)]));
  assert.equal(by.get('withdrawn-pct'), '1000000');
  assert.equal(by.get('annualized-bps'), '498630', '1% a year on 100M for 182 days');
  assert.equal(by.has('fixed'), false, 'past 3 months, the fee no longer applies');
  assert.equal(simulateWithdrawal(d, rules, { date: '2026-07-01' }).penalties.length, 3);
});

test('refusals: no access, minimum holding, partial rules; the figures still show what the bank would pay', () => {
  const locked = simulateWithdrawal(d, { ...R, access: { early: 'not-allowed' } }, { date: day100 });
  assert.equal(locked.allowed, false);
  assert.match(locked.refusals[0], /no withdrawal before maturity/);
  assert.equal(s(locked.recalculatedInterest), '1000000');
  const hold = { ...R, access: { early: 'allowed' as const, minHoldingDays: 30 } };
  assert.equal(simulateWithdrawal(d, hold, { date: '2026-06-20' }).allowed, false);
  assert.equal(simulateWithdrawal(d, hold, { date: '2026-07-01' }).allowed, true);
  assert.match(simulateWithdrawal(d, R, { date: day100, amount: '10000000' }).refusals[0], /Only the whole deposit/);
  const partial = { ...R, access: { early: 'allowed' as const, partial: { minAmount: '5000000', minRemaining: '50000000', increment: '1000000' } } };
  const ok = simulateWithdrawal(d, partial, { date: day100, amount: '20000000' });
  assert.equal(ok.allowed, true);
  assert.equal(ok.kind, 'partial');
  assert.equal(s(ok.remaining), '80000000');
  assert.equal(s(ok.recalculatedInterest), '200000', 'the rule on the part withdrawn only');
  const bad = simulateWithdrawal(d, partial, { date: day100, amount: '60500000' });
  assert.deepEqual(bad.refusals.map((x) => x.split(' ')[0]), ['At', 'Withdrawals']);
  assert.match(simulateWithdrawal(d, partial, { date: day100, amount: '200000000' }).refusals[0], /holds 100,000,000/);
  assert.equal(simulateWithdrawal(d, R, { date: '2026-01-01' }).allowed, false, 'before it starts');
});

test('at maturity: nothing lost, no charges; notice moves the arrival', () => {
  const w = simulateWithdrawal(d, R, { date: '2027-06-01' });
  assert.equal(w.kind, 'at-maturity');
  assert.equal(s(w.financialImpact), '0');
  assert.equal(w.penalties.length, 0);
  const n = simulateWithdrawal(d, { ...R, access: { early: 'allowed', noticeDays: 31 } }, { date: day100 });
  assert.equal(n.availableOn, '2026-10-10');
});

test('cheapest first: allowed before refused, then by what it costs now', () => {
  const a = simulateWithdrawal({ ...d, id: 'a' }, R, { date: day100 });
  const b = simulateWithdrawal({ ...d, id: 'b' }, { ...R, penalties: [] }, { date: day100 });
  const c = simulateWithdrawal({ ...d, id: 'c' }, { ...R, access: { early: 'not-allowed' } }, { date: day100 });
  assert.deepEqual(cheapestFirst([c, a, b]).map((x) => x.depositId), ['b', 'a', 'c']);
});

test('schema: penalties and partial access are checked strictly', () => {
  const base = findRule('vn-maturity', 1)!;
  const ok = validateRule({ ...base, penalties: [{ basis: 'fixed', amount: '500000' }, { basis: 'annualized-bps', bps: 50, untilMonths: 6, label: 'Break cost' }],
    access: { early: 'allowed', minHoldingDays: 30, partial: { minRemaining: '1000000' } } });
  assert.ok(ok.ok, JSON.stringify(ok));
  const bad = validateRule({ ...base, penalties: [{ basis: 'fixed', amount: -5 }, { basis: 'withdrawn-pct', pct: 150 }, { basis: 'magic' }],
    access: { early: 'allowed', partial: { minAmount: 'lots' } } });
  assert.equal(bad.ok, false);
  const errs = (bad as { errors: string[] }).errors.join('\n');
  assert.match(errs, /penalties\[0\]\.amount/);
  assert.match(errs, /penalties\[1\]\.pct/);
  assert.match(errs, /penalties\[2\]\.basis/);
  assert.match(errs, /partial\.minAmount/);
});
