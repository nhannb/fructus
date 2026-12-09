// Withdrawals in the add-on (engine.ts, impact.ts, renewal.ts, matching.ts, archive.ts, settings.ts). Figures are
// worked out by hand: Vietnam's rule is simple interest, Actual/365, paid at maturity, in whole dong, and an early
// withdrawal earns the demand rate of 0.1%.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { periodsOf } from './archive.ts';
import { figures, moneyProblem, principalOf, schedule, withdrawalsOutside, type Term } from './engine.ts';
import { impactOfChange } from './impact.ts';
import { endedPeriods } from './matching.ts';
import { renew } from './renewal.ts';
import { load } from './settings.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };
// 40,000,000 taken out on 2026-12-01, 183 days in.
const taken: Term = { ...t, withdrawals: [{ id: 'w1', amount: 40_000_000, date: '2026-12-01' }] };

test('withdrawals: the principal is what stays in; the part taken out is settled by the early-withdrawal rule', () => {
  // Stays in: 60,000,000 × 5.5% = 3,300,000. The part: 40,000,000 × 0.1% × 183/365 = 20,054.79 → 20,055.
  assert.equal(principalOf(taken), 60_000_000);
  const f = figures(taken, '2027-06-01', VN);
  assert.equal(f.withdrawalsNet, 20_055);
  assert.equal(f.atMaturityNet, 3_320_055);
  assert.equal(f.atMaturity, 3_300_000, 'the gross figure is the money still in');
  assert.deepEqual(schedule(taken, VN).map((p) => p.net), [3_300_000]);
  assert.equal(figures(t, '2027-06-01', VN).withdrawalsNet, 0);
});

test('withdrawals: earned so far counts the settled part from its day', () => {
  // 2026-11-30: 100,000,000 × 5.5% × 182/365 = 2,742,465.75 → 2,742,466.
  assert.equal(figures(taken, '2026-11-30', VN).earnedNet, 2_742_466);
  // 2026-12-01: 60,000,000 × 5.5% × 183/365 = 1,654,520.55 → 1,654,521, and 20,055 settled.
  assert.equal(figures(taken, '2026-12-01', VN).earnedNet, 1_674_576);
});

test('withdrawals: the impact preview drops on the day; the change is the interest given up at maturity', () => {
  const i = impactOfChange(t, taken, VN, '2026-12-01');
  assert.equal(i.before, 5_500_000);
  assert.equal(i.after, 3_320_055);
  assert.equal(i.change, -2_179_945);
  const on = i.points.find((p) => p.date === '2026-12-01')!;
  assert.ok(on.after < on.before);
});

test('withdrawals: a term whose dates or amount change must still fit them', () => {
  assert.equal(moneyProblem(taken), undefined);
  assert.deepEqual(withdrawalsOutside({ ...taken, start: '2026-12-15' }).map((w) => w.id), ['w1']);
  assert.match(moneyProblem({ ...taken, amount: 40_000_000 })!, /less than what is in on 2026-12-01/);
});

test('withdrawals: renewal starts the next period from what stays in and keeps them in the history', () => {
  const next = renew(taken, 'principal', VN);
  assert.equal(next.amount, 60_000_000);
  assert.equal(next.withdrawals, undefined, 'the new period has none yet');
  assert.deepEqual(next.history![0].withdrawals, taken.withdrawals);
  // The ended period, rebuilt for matching, owes the same payment; the Archive shows what stayed in.
  assert.deepEqual(schedule(endedPeriods(next)[0], VN).map((p) => p.net), [3_300_000]);
  assert.deepEqual(periodsOf({ ...next, closedAt: '2028-06-01' }, VN).map((p) => p.amount), [60_000_000, 60_000_000]);
});

test('withdrawals: kept on load, in date order; junk dropped', () => {
  const stored = { ...t, templateId: 'vn-maturity', withdrawals: [
    { id: 'b', amount: 2, date: '2026-09-01' }, { id: 'a', amount: 1, date: '2026-08-01' },
    { id: 'bad', amount: 0, date: '2026-08-01' }, { id: 'bad2', amount: 1, date: 'soon' }, null
  ] };
  const l = load(JSON.stringify({ version: 2 }), JSON.stringify([stored]));
  assert.deepEqual(l.terms[0].withdrawals, [{ id: 'a', amount: 1, date: '2026-08-01' }, { id: 'b', amount: 2, date: '2026-09-01' }]);
  assert.equal('withdrawals' in load(JSON.stringify({ version: 2 }), JSON.stringify([{ ...t, templateId: 'vn-maturity' }])).terms[0], false);
});
