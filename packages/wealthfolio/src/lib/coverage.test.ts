// Coverage of terms by account balances (coverage.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Term } from './engine.ts';
import { coverage } from './coverage.ts';

const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };

test('coverage: the terms on an account within its balance, summed exactly', () => {
  const c = coverage([t, { ...t, id: 't2', accountId: 'b', amount: 10 }], new Map([['a', 150_000_000], ['b', 5]]));
  assert.equal(c.get('a')!.over, false);
  assert.equal(c.get('b')!.over, true);
  assert.equal(coverage([{ ...t, amount: 0.1 }, { ...t, id: 't2', amount: 0.2 }], new Map([['a', 0.3]])).get('a')!.inTerms, 0.3, 'decimal sum');
  assert.equal(coverage([{ ...t, amount: 0.1 }, { ...t, id: 't2', amount: 0.2 }], new Map([['a', 0.3]])).get('a')!.over, false);
});
