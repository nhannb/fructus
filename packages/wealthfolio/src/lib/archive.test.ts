// The Archive's periods, totals and grouping (archive.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archiveGroups, periodsOf, totalInterest } from './archive.ts';
import type { Rules, Term } from './engine.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const TAXED: Rules = { ...VN, taxPct: 5 };
const closed: Term = {
  id: 'c', accountId: 'a', amount: 52_976_000, rate: 5.8, start: '2025-06-10', months: 6,
  closedAt: '2025-12-12', closedInterest: 1_532_000, closedInterestBasis: 'actual',
  history: [
    { start: '2024-06-10', months: 6, amount: 50_000_000, rate: 6, paid: 1_504_000, rolloverBasis: 'actual', rolledOverInterest: 1_504_000, rules: VN },
    { start: '2024-12-10', months: 6, amount: 51_504_000, rate: 5.7, paid: null, rolloverBasis: 'estimated', rolledOverInterest: 1_472_000, rules: VN }
  ]
};

test('a closed term is the whole run of its periods, the closed one last, with each period\'s interest', () => {
  const p = periodsOf(closed, VN, { id: 'vn-maturity', version: 1 });
  assert.deepEqual(p.map((x) => [x.start, x.interest, x.basis, x.rolledOver, x.closed]), [
    ['2024-06-10', 1_504_000, 'actual', true, false],
    ['2024-12-10', 1_472_000, 'estimated', true, false],
    ['2025-06-10', 1_532_000, 'actual', false, true]
  ]);
  assert.deepEqual(totalInterest(p), { amount: 4_508_000, unrecorded: 0 });
  assert.deepEqual(p[2].rule, { id: 'vn-maturity', version: 1 });
});

test('rules are shown for the first period and wherever they changed', () => {
  assert.deepEqual(periodsOf(closed, VN).map((x) => x.showRules), [true, false, false]);
  assert.deepEqual(periodsOf(closed, TAXED).map((x) => x.showRules), [true, false, true], 'the last period changed tax');
  const legacy: Term = { ...closed, history: closed.history!.map(({ rules: _, ...h }) => h) };
  assert.deepEqual(periodsOf(legacy, VN).map((x) => x.showRules), [false, false, true], 'history before 0.6 kept no rules');
});

test('periods without a recorded amount are counted apart, never as zero', () => {
  const t: Term = { ...closed, closedInterest: undefined, closedInterestBasis: undefined,
    history: [{ start: '2024-06-10', months: 6, amount: 50_000_000, rate: 6, paid: null, rolloverBasis: 'none', rolledOverInterest: 0 },
      { start: '2024-12-10', months: 6, amount: 50_000_000, rate: 6, paid: 1_400_000, rolloverBasis: 'none', rolledOverInterest: 0 }] };
  const p = periodsOf(t, VN);
  assert.deepEqual(p.map((x) => x.basis), ['unknown', 'paid-out', 'unknown']);
  assert.deepEqual(totalInterest(p), { amount: 1_400_000, unrecorded: 2 });
  assert.deepEqual(totalInterest(periodsOf({ ...closed, amount: 0.1, closedInterest: 0.2, history: [{ ...closed.history![0], paid: 0.1, rolloverBasis: 'actual' }] }, VN)).amount, 0.3, 'summed exactly');
});

test('the archive: by year closed, newest first; active terms left out', () => {
  const at = (id: string, closedAt?: string): Term => ({ ...closed, id, ...(closedAt ? { closedAt } : { closedAt: undefined }) });
  const g = archiveGroups([at('a', '2025-03-01'), at('b', '2026-01-15'), at('active'), at('c', '2025-11-30'), at('d', '2026-06-01')]);
  assert.deepEqual(g.map((x) => [x.year, x.terms.map((t) => t.id)]), [['2026', ['d', 'b']], ['2025', ['c', 'a']]]);
});
