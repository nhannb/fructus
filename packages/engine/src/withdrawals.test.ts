// Recorded withdrawals (interest.ts): principal taken out during a term. Expected figures are worked out by hand below
// each test (simple interest, Actual/365, whole units), not taken from the code's output.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculate, DepositError, piecesOf, principalOf, schedule, settlementsOf, simulateWithdrawal, type Deposit, type Rules } from './index.ts';

const SIMPLE: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.1 } };
const n = (x: { toNumber(): number }) => x.toNumber();
// 10,000 at 5% for 12 months from 2026-01-01; 4,000 taken out on 2026-07-01 (181 days in).
const base: Deposit = { id: 'w', principal: 10_000, ratePct: 5, start: '2026-01-01', months: 12, currency: 'USD' };
const d: Deposit = { ...base, withdrawals: [{ date: '2026-07-01', principal: 4_000 }] };

test('withdrawal: what stays in earns as before, as if it had always been that size', () => {
  // 6,000 × 5% × 365/365 = 300.
  const c = calculate(d, SIMPLE, '2027-01-01');
  assert.equal(n(c.principal), 6_000);
  assert.equal(n(principalOf(d)), 6_000);
  assert.equal(n(c.expected.gross), 300);
  assert.equal(n(c.expectedMaturityAmount), 6_300);
  assert.ok(c.assumptions.some((a) => a.startsWith('A withdrawal takes')));
});

test('withdrawal: the part taken out is settled on its day by the early-withdrawal rule', () => {
  // Demand rate 0.1% for 181 days on 4,000: 4,000 × 0.1% × 181/365 = 1.9836 → 2. Nothing paid before.
  const [s] = calculate(d, SIMPLE, '2027-01-01').withdrawals;
  assert.equal(s.date, '2026-07-01');
  assert.equal(n(s.principal), 4_000);
  assert.equal(n(s.ruleNet), 2);
  assert.equal(n(s.paidNet), 0);
  assert.equal(n(s.net), 2);
});

test('withdrawal: settles what the "what if" simulation said it would', () => {
  const sim = simulateWithdrawal(base, SIMPLE, { date: '2026-07-01', amount: 4_000 });
  assert.equal(n(settlementsOf(d, SIMPLE)[0].net), n(sim.recalculatedInterest));
  const penalty: Rules = { ...SIMPLE, early: { kind: 'penaltyMonths', months: 3 } };
  const dp = { ...d, withdrawals: [{ date: '2026-02-01', principal: 4_000 }] };
  const simP = simulateWithdrawal(base, penalty, { date: '2026-02-01', amount: 4_000 });
  // 31 days: 4,000 × 5% × 31/365 = 16.99 → 17 earned; 3 months' interest 50; 17 − 50 = −33, out of principal.
  assert.equal(n(settlementsOf(dp, penalty)[0].net), -33);
  assert.equal(n(simP.penalties[0].amount), 33);
});

test('withdrawal: interest accrued counts the part only until its day', () => {
  // 2026-06-15, before: 10,000 × 5% × 165/365 = 226.03 → 226.
  assert.equal(n(calculate(d, SIMPLE, '2026-06-15').accrued.gross), 226);
  // On the day the part is gone: 6,000 × 5% × 181/365 = 148.77 → 149. 2026-10-01: 6,000 × 5% × 273/365 = 224.38 → 224.
  assert.equal(n(calculate(d, SIMPLE, '2026-07-01').accrued.gross), 149);
  assert.equal(n(calculate(d, SIMPLE, '2026-10-01').accrued.gross), 224);
});

test('withdrawal: takes from the original amount and each top-up in, in proportion; not from later top-ups', () => {
  // In on 2026-07-01: 10,000 + 5,000 (from 2026-03-01) = 15,000; 6,000 is 40%: 4,000 and 2,000. 1,000 added later is untouched.
  const t: Deposit = { ...base, topUps: [{ start: '2026-03-01', principal: 5_000 }, { start: '2026-09-01', principal: 1_000 }], withdrawals: [{ date: '2026-07-01', principal: 6_000 }] };
  const p = piecesOf(t);
  assert.deepEqual(p.map((x) => [n(x.principal), x.slices.map((s) => n(s.principal))]), [[6_000, [4_000]], [3_000, [2_000]], [1_000, []]]);
  // 6,000 × 5% = 300; 3,000 × 5% × 306/365 = 125.75; 1,000 × 5% × 122/365 = 16.71; 442.47 → 442.
  assert.equal(n(calculate(t, SIMPLE, '2027-01-01').expected.gross), 442);
  assert.equal(n(principalOf(t)), 10_000);
});

test('withdrawal: periodic payments before its day are on the whole amount; what the part got is counted', () => {
  // 12,000 at 4% paid quarterly; 3,000 taken out on 2026-05-16, in Q2.
  // Q1 (90 days), whole: 480 × 90/365 = 118.36 → 118. Q2 (91 days), 9,000: 360 × 91/365 = 89.75 → 90.
  // The part: demand 0.1% for 135 days = 3,000 × 0.1% × 135/365 = 1.11 → 1; it got 120 × 90/365 = 29.59 → 30 in Q1.
  // Settled: 1 − 30 = −29 (the bank takes back what the part was paid beyond the demand rate).
  const q: Deposit = { id: 'q', principal: 12_000, ratePct: 4, start: '2026-01-01', months: 12, currency: 'USD', withdrawals: [{ date: '2026-05-16', principal: 3_000 }] };
  const r: Rules = { ...SIMPLE, payout: 'quarterly' };
  assert.deepEqual(schedule(q, r).slice(0, 2).map((p) => n(p.gross)), [118, 90]);
  const [s] = settlementsOf(q, r);
  assert.deepEqual([n(s.ruleNet), n(s.paidNet), n(s.net)], [1, 30, -29]);
});

test('withdrawal: a payment on its day is still on the whole amount', () => {
  // Taken out on 2026-04-01, the Q1 payment day: Q1 is 118 on 12,000; the part got its 30 of it.
  const q: Deposit = { id: 'q', principal: 12_000, ratePct: 4, start: '2026-01-01', months: 12, currency: 'USD', withdrawals: [{ date: '2026-04-01', principal: 3_000 }] };
  const r: Rules = { ...SIMPLE, payout: 'quarterly' };
  assert.equal(n(schedule(q, r)[0].gross), 118);
  assert.equal(n(calculate(q, r, '2026-04-01').accrued.gross), 118);
  assert.equal(n(settlementsOf(q, r)[0].paidNet), 30);
});

test('withdrawal: refused when it does not fit the deposit', () => {
  const bad = (w: Deposit['withdrawals'], m: RegExp) => assert.throws(() => calculate({ ...base, withdrawals: w }, SIMPLE, '2026-08-01'), (e: Error) => e instanceof DepositError && m.test(e.message));
  bad([{ date: '2026-01-01', principal: 1 }], /after the start/);
  bad([{ date: '2027-01-01', principal: 1 }], /before maturity/);
  bad([{ date: '2026-05-01', principal: 0 }], /above 0/);
  bad([{ date: '2026-05-01', principal: 10_000 }], /less than what is in/);
  bad([{ date: '2026-05-01', principal: 6_000 }, { date: '2026-06-01', principal: 4_000 }], /withdrawals\[1\].*less than what is in on 2026-06-01 \(4000\)/);
  // A top-up later than the withdrawal isn't in yet.
  assert.throws(() => calculate({ ...base, topUps: [{ start: '2026-08-01', principal: 50_000 }], withdrawals: [{ date: '2026-05-01', principal: 20_000 }] }, SIMPLE, '2026-09-01'), /less than what is in/);
});

test('withdrawal: none recorded changes nothing', () => {
  const c = calculate({ ...base, withdrawals: [] }, SIMPLE, '2026-08-01');
  assert.deepEqual(c.withdrawals, []);
  assert.equal(n(c.expected.gross), n(calculate(base, SIMPLE, '2026-08-01').expected.gross));
  assert.ok(!c.assumptions.some((a) => a.startsWith('A withdrawal takes')));
});

test('withdrawal: a "what if" after a recorded one starts from what stays in', () => {
  // 6,000 left; taking 3,000 more on 2026-10-01 is half of it.
  const sim = simulateWithdrawal(d, SIMPLE, { date: '2026-10-01', amount: 3_000 });
  assert.equal(sim.kind, 'partial');
  assert.equal(n(sim.remaining), 3_000);
  // At maturity the 3,000 would have earned 3,000 × 5% = 150.
  assert.equal(n(sim.expectedInterest), 150);
});
