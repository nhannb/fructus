// Top-ups (interest.ts, withdrawal.ts, liquidity.ts): money added during a term. Expected figures are worked out by
// hand below each test (simple interest, Actual/365), not taken from the code's output.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculate, DepositError, interestSummary, principalOf, schedule, simulateWithdrawal, type Deposit, type Rules
} from './index.ts';

const SIMPLE: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.1 } };
const n = (x: { toNumber(): number }) => x.toNumber();
// 10,000 at 5% for 12 months from 2026-01-01 (365 days), and 5,000 added on 2026-07-01 (184 days before maturity).
const d: Deposit = {
  id: 'd', principal: 10_000, ratePct: 5, start: '2026-01-01', months: 12, currency: 'USD',
  topUps: [{ start: '2026-07-01', principal: 5_000 }]
};

test('top-up: earns from its own day at the deposit rate, and matures with the deposit', () => {
  // 10,000 × 5% × 365/365 = 500; 5,000 × 5% × 184/365 = 126.0274; 626.0274 → 626.
  const c = calculate(d, SIMPLE, '2027-01-01');
  assert.equal(n(c.expected.gross), 626);
  assert.equal(n(c.principal), 15_000);
  assert.equal(n(principalOf(d)), 15_000);
  assert.equal(n(c.expectedMaturityAmount), 15_626);
  assert.equal(c.maturity, '2027-01-01');
  assert.ok(c.assumptions.some((a) => a.startsWith('Each top-up earns interest')));
  assert.ok(!calculate({ ...d, topUps: [] }, SIMPLE, '2027-01-01').assumptions.some((a) => a.startsWith('Each top-up')));
});

test('top-up: accrued interest counts it only from its day', () => {
  // 2026-10-01: 500 × 273/365 = 373.9726, plus 250 × 92/365 = 63.0137; 436.9863 → 437.
  assert.equal(n(calculate(d, SIMPLE, '2026-10-01').accrued.gross), 437);
  // 2026-06-15, before the top-up: 500 × 165/365 = 226.0274 → 226.
  assert.equal(n(calculate(d, SIMPLE, '2026-06-15').accrued.gross), 226);
});

test('top-up: its own rate', () => {
  // 5,000 × 6% × 184/365 = 151.2329; with 500: 651.2329 → 651.23 to the cent.
  const own: Deposit = { ...d, topUps: [{ start: '2026-07-01', principal: 5_000, ratePct: 6 }] };
  assert.equal(calculate(own, { ...SIMPLE, rounding: { decimals: 2, mode: 'half-up' } }, '2027-01-01').expected.gross.toString(), '651.23');
});

test('top-up: a payment is one amount, rounded once', () => {
  // 10,000 × 1.004% × 365/365 = 100.4; 25,000 × 1.004% × 146/365 (2026-08-08 to 2027-01-01) = 100.4.
  // One payment of 200.8 → 201. Rounding each part first would give 100 + 100 = 200.
  const odd: Deposit = { id: 'o', principal: 10_000, ratePct: 1.004, start: '2026-01-01', months: 12, currency: 'USD', topUps: [{ start: '2026-08-08', principal: 25_000 }] };
  assert.equal(n(calculate(odd, SIMPLE, '2027-01-01').expected.gross), 201);
});

test('top-up: paid on the deposit\'s payment dates; its first period runs from its own day', () => {
  // 12,000 at 4%, paid quarterly from 2026-01-01; 6,000 added on 2026-05-16.
  // Q1 (90 days):  480 × 90/365 = 118.3562 → 118.
  // Q2 (91 days):  480 × 91/365 = 119.6712, plus 240 × 46/365 (2026-05-16 to 07-01) = 30.2466; 149.9178 → 150.
  // Q3 (92 days):  480 × 92/365 = 120.9863, plus 240 × 92/365 = 60.4932; 181.4795 → 181. Q4 (92 days): the same.
  const q: Deposit = { id: 'q', principal: 12_000, ratePct: 4, start: '2026-01-01', months: 12, currency: 'USD', topUps: [{ start: '2026-05-16', principal: 6_000 }] };
  const pays = schedule(q, { ...SIMPLE, payout: 'quarterly' });
  assert.deepEqual(pays.map((p) => [p.date, n(p.gross)]), [['2026-04-01', 118], ['2026-07-01', 150], ['2026-10-01', 181], ['2027-01-01', 181]]);
  assert.equal(pays[1].from, '2026-04-01', 'the period is the deposit\'s');
});

test('top-up: early withdrawal holds each part from its own day', () => {
  // Demand rate 0.1% on 2026-10-01: 10,000 × 0.1% × 273/365 = 7.4795, plus 5,000 × 0.1% × 92/365 = 1.2603; 8.7397 → 9.
  assert.equal(n(calculate(d, SIMPLE, '2026-10-01').earlyWithdrawal.net), 9);
  // On 2026-06-15 the top-up is not in yet: 10,000 × 0.1% × 165/365 = 4.5205 → 5.
  assert.equal(n(calculate(d, SIMPLE, '2026-06-15').earlyWithdrawal.net), 5);
});

test('top-up: a partial withdrawal takes from each part in proportion', () => {
  // Half of 15,000: 5,000 of the original and 2,500 of the top-up. At maturity: 250 + 2,500 × 5% × 184/365 = 63.0137;
  // 313.0137 → 313.
  const sim = simulateWithdrawal(d, SIMPLE, { date: '2026-10-01', amount: 7_500 });
  assert.equal(sim.kind, 'partial');
  assert.equal(n(sim.amount), 7_500);
  assert.equal(n(sim.remaining), 7_500);
  assert.equal(n(sim.expectedInterest), 313);
  assert.ok(sim.assumptions.some((a) => a.includes('in proportion')));
  assert.equal(n(simulateWithdrawal(d, SIMPLE, { date: '2026-10-01' }).amount), 15_000, 'the whole deposit includes the top-up');
});

test('top-up: the average rate is weighted by each part', () => {
  // (10,000 × 5 + 5,000 × 6.5) / 15,000 = 5.5%.
  const s = interestSummary([{ deposit: { ...d, topUps: [{ start: '2026-07-01', principal: 5_000, ratePct: 6.5 }] }, rules: SIMPLE }], '2026-10-01');
  assert.equal(n(s[0].principal), 15_000);
  assert.equal(n(s[0].averageRatePct!), 5.5);
});

test('top-up: only after the start and before maturity, above 0', () => {
  for (const [u, why] of [
    [{ start: '2026-01-01', principal: 1 }, /topUps\[0\]\.start: after the start/],
    [{ start: '2027-01-01', principal: 1 }, /before maturity \(2027-01-01\)/],
    [{ start: '2026-02-30', principal: 1 }, /topUps\[0\]\.start: not a date/],
    [{ start: '2026-03-01', principal: 0 }, /topUps\[0\]\.principal: above 0/],
    [{ start: '2026-03-01', principal: 1, ratePct: -1 }, /topUps\[0\]\.rate: 0 or more/]
  ] as const) assert.throws(() => calculate({ ...d, topUps: [u] }, SIMPLE, '2026-10-01'), (e: Error) => e instanceof DepositError && why.test(e.message));
});
