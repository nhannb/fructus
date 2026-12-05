// Deposit-insurance exposure per bank (insurance.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldValues, type Term } from './engine.ts';
import { insurance } from './insurance.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };

test('insurance: per bank, principal and interest within the insured limit', () => {
  const f = (bank: string) => ({ bank });
  const ladder = [t, { ...t, id: 't2', fields: f('bank a ') }, { ...t, id: 't3', fields: f('Other'), amount: 1 }, { ...t, id: 't4', accountId: 'usd' }];
  const vnLimit = templateOf('vn-maturity').insured;
  const ins = insurance(ladder, '2026-12-05', VN, 'bank', () => vnLimit, (id) => (id === 'usd' ? 'USD' : 'VND'));
  assert.equal(ins.get('bank a|VND')!.exposure, 2 * (100_000_000 + 2_817_808));
  assert.equal(ins.get('bank a|VND')!.over, true, 'two 100M terms at one bank pass the 125M limit');
  assert.equal(ins.get('other|VND')!.over, false);
  assert.equal(ins.size, 2, 'the USD account is not under a VND limit');
  assert.equal(insurance(ladder, '2026-12-05', VN, 'bank', () => undefined, () => 'VND').size, 0);
  assert.equal(insurance(ladder, '2026-12-05', VN, '', () => vnLimit, () => 'VND').size, 0, 'no field: no check');
  assert.deepEqual(fieldValues(ladder, 'bank'), ['Bank A', 'Other']);
});
