// Renewal (renewal.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { figures, type Term } from './engine.ts';
import { renew } from './renewal.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };

test('renew: with the interest after tax, or the principal only, at a new rate from the due date; history kept', () => {
  const all = renew(t, 'all', VN, { rate: '5.2', paid: 5_500_000 });
  assert.equal(all.amount, 105_500_000);
  assert.equal(all.start, '2027-06-01');
  assert.equal(all.rate, 5.2);
  assert.equal(figures(all, '2027-06-01', VN).atMaturity, 5_501_030, '366 days: 2028 is a leap year');
  assert.deepEqual(all.history, [{
    start: '2026-06-01', months: 12, amount: 100_000_000, rate: 5.5, paid: 5_500_000,
    rolloverBasis: 'actual', rolledOverInterest: 5_500_000, rules: VN
  }]);
  const estimated = renew(t, 'all', { ...VN, taxPct: 10 });
  assert.equal(estimated.amount, 104_950_000, 'expected interest, net of tax');
  assert.equal(estimated.history![0].rolloverBasis, 'estimated');
  assert.equal(estimated.history![0].rolledOverInterest, 4_950_000);
  assert.equal(renew(t, 'principal', VN).amount, 100_000_000);
  assert.equal(renew(t, 'principal', VN).history![0].rolloverBasis, 'none');
  assert.deepEqual(renew(t, 'all', VN).fields, { bank: 'Bank A' }, 'fields go along');
  assert.throws(() => renew(t, 'x' as 'all', VN), /mode/);
  assert.equal(renew({ ...t, amount: 0.1 }, 'all', VN, { paid: 0.2 }).amount, 0.3, 'principal plus interest summed in decimal');
});
