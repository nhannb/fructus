// Deposit-insurance exposure per bank (insurance.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldValues, type Term } from './engine.ts';
import { DEFAULT_INSURANCE, insurance, insuranceLimits } from './insurance.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };

test('insurance: per bank, principal and interest within the limit of the account currency', () => {
  const f = (bank: string) => ({ bank });
  const ladder = [t, { ...t, id: 't2', fields: f('bank a ') }, { ...t, id: 't3', fields: f('Other'), amount: 1 }, { ...t, id: 't4', accountId: 'usd' }];
  const limits = insuranceLimits();
  const ins = insurance(ladder, '2026-12-05', VN, 'bank', limits, (id) => (id === 'usd' ? 'USD' : 'VND'));
  assert.equal(ins.get('bank a|VND')!.exposure, 2 * (100_000_000 + 2_817_808));
  assert.equal(ins.get('bank a|VND')!.limit, 125_000_000);
  assert.equal(ins.get('bank a|VND')!.over, true, 'two 100M terms at one bank pass the 125M limit');
  assert.equal(ins.get('other|VND')!.over, false);
  assert.equal(ins.get('bank a|USD')!.limit, 250_000, 'each currency under its own limit');
  assert.equal(insurance(ladder, '2026-12-05', VN, 'bank', {}, () => 'VND').size, 0, 'a currency with no limit is not checked');
  assert.equal(insurance(ladder, '2026-12-05', VN, '', limits, () => 'VND').size, 0, 'no field: no check');
  assert.deepEqual(fieldValues(ladder, 'bank'), ['Bank A', 'Other']);
});

test('insurance limits: the defaults, with your own figures over them', () => {
  assert.equal(insuranceLimits().VND, DEFAULT_INSURANCE.VND);
  assert.deepEqual(insuranceLimits({ VND: 200_000_000, THB: 1_000_000 }), { ...DEFAULT_INSURANCE, VND: 200_000_000, THB: 1_000_000 });
  const ins = insurance([t], '2026-12-05', VN, 'bank', insuranceLimits({ VND: 200_000_000 }), () => 'VND');
  assert.equal(ins.get('bank a|VND')!.over, false, 'your figure replaces the default');
});
