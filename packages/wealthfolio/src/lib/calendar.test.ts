import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendar } from './calendar.ts';
import { matchPayments } from './matching.ts';
import { schedule, type Term } from './engine.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const a: Term = { id: 'a', accountId: 'acc', amount: 10_000_000, rate: 6, start: '2026-03-10', months: 12, fields: { bank: 'Bank A' } };
const q: Term = { id: 'q', accountId: 'acc', amount: 20_000_000, rate: 7, start: '2026-11-15', months: 6, rules: { ...VN, payout: 'quarterly' }, fields: { bank: 'Bank B, Ltd' } };
const late: Term = { id: 'l', accountId: 'acc', amount: 5_000_000, rate: 5, start: '2025-11-01', months: 1 };

test('calendar: months from the current one, maturities with principal, payouts without, unmatched past payments on top', () => {
  const terms = [a, q, late];
  const pays = terms.flatMap((t) => schedule(t, VN));
  const matched = matchPayments(pays, [], '2026-12-05');
  const c = calendar(terms, '2026-12-05', VN, matched, 12);
  assert.equal(c.months.length, 12);
  assert.equal(c.months[0].month, '2026-12');
  assert.equal(c.months.at(-1)!.month, '2027-11');
  assert.deepEqual(c.overdue.map((i) => `${i.term.id} ${i.date}`), ['l 2025-12-01']);
  const feb = c.months.find((m) => m.month === '2027-02')!;
  assert.deepEqual(feb.items.map((i) => [i.kind, i.principal]), [['payout', 0]], 'the quarterly payout');
  const mar = c.months.find((m) => m.month === '2027-03')!;
  assert.equal(mar.principal, 10_000_000);
  assert.equal(mar.interest, 600_000);
  const may = c.months.find((m) => m.month === '2027-05')!;
  assert.equal(may.items[0].kind, 'maturity');
  assert.equal(calendar(terms, '2026-12-05', VN, matched, 6).months.length, 6);
});

test('calendar: a matched past payment is not overdue, and shows in its month when in the window', () => {
  const pays = schedule(late, VN);
  const m = matchPayments(pays, [{ id: 'p', accountId: 'acc', date: '2025-12-02', amount: pays[0].net }], '2025-12-20');
  const c = calendar([late], '2025-12-20', VN, m, 12);
  assert.equal(c.overdue.length, 0);
  assert.equal(c.months[0].items[0].paid?.id, 'p');
});
