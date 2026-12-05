import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cashItem, classify, interestSummary, ladder, notes, overview, realYield, type Deposit, type LiquidityItem, type Rules } from './index.ts';

const VN: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.1 } };
const LOCKED: Rules = { ...VN, early: { kind: 'none' }, access: { early: 'not-allowed' } };
const FREE: Rules = { ...VN, early: { kind: 'fraction', pct: 100 } };
const dep = (id: string, start: string, months: number, principal = 100_000_000, currency = 'VND'): Deposit =>
  ({ id, principal, ratePct: 5.5, start, months, currency });
const asOf = '2026-12-05';

test('classes: matured is available; no access is locked; losing interest is restricted; keeping it is available', () => {
  const matured = classify(dep('m', '2025-06-01', 12), VN, asOf);
  assert.equal(matured.class, 'available');
  assert.equal(matured.freeOn, asOf);
  const locked = classify(dep('l', '2026-06-01', 12), LOCKED, asOf);
  assert.equal(locked.class, 'locked');
  assert.equal(locked.freeOn, '2027-06-01');
  const restricted = classify(dep('r', '2026-06-01', 12), VN, asOf);
  assert.equal(restricted.class, 'restricted');
  assert.equal(restricted.earlyCost.toString(), String(2_817_808 - 51_233), 'the interest given up');
  assert.match(restricted.reason, /gives up 2,766,575 VND/);
  assert.equal(classify(dep('f', '2026-06-01', 12), FREE, asOf).class, 'available', 'a no-penalty deposit');
  const notice = classify(dep('n', '2026-06-01', 12), { ...FREE, access: { early: 'allowed', noticeDays: 30 } }, asOf);
  assert.equal(notice.class, 'restricted', 'free of cost, but only after notice');
  assert.match(notice.reason, /30 days' notice/);
  const penalty = classify(dep('p', '2026-11-01', 12), { ...VN, early: { kind: 'penaltyMonths', months: 3 } }, asOf);
  assert.match(penalty.reason, /part of the principal is lost/);
});

const items: LiquidityItem[] = [
  classify(dep('a', '2026-01-10', 12), VN, asOf), // free 2027-01-10, 36 days out
  classify(dep('b', '2026-06-01', 12), LOCKED, asOf), // 2027-06-01, 178 days out
  classify(dep('c', '2026-06-15', 12), LOCKED, asOf), // 2027-06-15, 192 days out
  classify(dep('d', '2025-06-01', 12), VN, asOf), // matured
  classify(dep('u', '2026-06-01', 24, 10_000, 'USD'), VN, asOf),
  cashItem({ id: 'cash', currency: 'VND', amount: '20000000' }, asOf)
];

test('overview: per currency, never mixed', () => {
  const o = overview(items);
  assert.deepEqual(o.map((x) => x.currency), ['VND', 'USD']);
  const vnd = o[0];
  assert.equal(vnd.total.toString(), '420000000');
  assert.equal(vnd.available.toString(), '120000000');
  assert.equal(vnd.restricted.toString(), '100000000');
  assert.equal(vnd.locked.toString(), '200000000');
  assert.equal(o[1].restricted.toString(), '10000');
});

test('ladder: principal by when it comes free, per currency', () => {
  const l = ladder(items, asOf).get('VND')!;
  assert.deepEqual(l.map((r) => [r.id, r.principal.toString(), r.count]), [
    ['now', '120000000', 2], ['30d', '0', 0], ['90d', '100000000', 1], ['180d', '100000000', 1], ['365d', '100000000', 1], ['later', '0', 0]
  ]);
  assert.equal(ladder(items, asOf).get('USD')!.find((r) => r.id === 'later')!.count, 1, 'two years out');
});

test('notes: concentration in one window, below a target, mostly locked; information, per currency', () => {
  const n = notes(items, asOf, { targets: new Map([['VND', '150000000']]) });
  const vnd = n.filter((x) => x.currency === 'VND');
  assert.deepEqual(vnd.map((x) => x.kind), ['concentration', 'below-target']);
  assert.match(vnd[0].message, /67% of the VND not available now \(2 deposits\) comes free within 30 days of 2027-06-01/);
  assert.equal(notes([items[1], items[2]], asOf).some((x) => x.kind === 'mostly-locked'), true);
  assert.equal(notes([items[0]], asOf).length, 0, 'one deposit is no concentration');
});

test('interest summary: expected and accrued per currency, weighted average rate', () => {
  const s = interestSummary([
    { deposit: dep('a', '2026-06-01', 12), rules: VN },
    { deposit: { ...dep('b', '2026-06-01', 12, 300_000_000), ratePct: 6.5 }, rules: VN },
    { deposit: dep('u', '2026-06-01', 12, 10_000, 'USD'), rules: VN }
  ], asOf);
  assert.equal(s[0].currency, 'VND');
  assert.equal(s[0].averageRatePct!.toString(), '6.25');
  assert.equal(s[0].expectedNet.toString(), String(5_500_000 + 19_500_000));
  assert.equal(s[1].principal.toString(), '10000');
  assert.equal(s[0].averageNetYieldPct!.toString(), '6.25', 'simple, untaxed: the rate itself');
  const taxed = interestSummary([{ deposit: dep('j', '2026-06-01', 12), rules: { ...VN, taxPct: 20, compounding: 'monthly' } }], asOf)[0];
  assert.equal(taxed.averageNetYieldPct!.toFixed(4), '4.5126', '5.5% monthly is 5.6408% APY, less 20% tax');
});

test('real yield: after inflation, by Fisher; inflation is given, never looked up', () => {
  assert.equal(realYield(6, 4).toFixed(4), '1.9231');
  assert.equal(realYield(3, 5).isNegative(), true, 'below inflation loses value');
  assert.equal(realYield(5, 0).toString(), '5');
  assert.throws(() => realYield(5, -100), RangeError);
});

test('classes count charges and holding periods', () => {
  const d: Deposit = { id: 'd', principal: '100000000', ratePct: '5.5', start: '2026-06-01', months: 12, currency: 'VND' };
  // 3.65% a year is exactly 10,000 VND a day on 100M: 100 days earn 1,000,000 against 1,506,849 accrued at 5.5%.
  const R: Rules = { ...VN, early: { kind: 'demand', rate: 3.65 }, penalties: [{ basis: 'fixed', amount: '500000', label: 'Break fee' }] };
  const r = classify(d, R, '2026-09-09');
  assert.equal(r.class, 'restricted');
  assert.equal(r.earlyCost.toString(), String(1_506_849 - 1_000_000 + 500_000));
  assert.match(r.reason, /break fee 500,000 VND/);
  assert.equal(classify(d, { ...R, access: { early: 'allowed', minHoldingDays: 200 } }, '2026-09-09').class, 'locked');
});
