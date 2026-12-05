// Money: an amount in one currency (money.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMoney, convert, CurrencyMismatchError, money, totalsByCurrency } from './index.ts';

test('money: never added across currencies; totals per currency; conversion only at a given rate', () => {
  assert.equal(addMoney(money(1, 'VND'), money('2.5', 'VND')).amount.toString(), '3.5');
  assert.throws(() => addMoney(money(1, 'VND'), money(1, 'USD')), CurrencyMismatchError);
  const t = totalsByCurrency([money(1, 'VND'), money(2, 'USD'), money(3, 'VND')]);
  assert.deepEqual([...t].map(([c, a]) => [c, a.toString()]), [['VND', '4'], ['USD', '2']]);
  assert.equal(convert(money(100, 'USD'), 'VND', '25000').amount.toString(), '2500000');
  assert.throws(() => convert(money(1, 'USD'), 'VND', 0), RangeError);
  assert.throws(() => money(1, 'dong'), RangeError);
});
