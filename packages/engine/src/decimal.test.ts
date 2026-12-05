// Decimal arithmetic and explicit rounding (decimal.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountText, dec, roundTo, sum } from './index.ts';

test('decimals: exact where floats are not; rounding is explicit', () => {
  assert.equal(dec(0.1).plus(0.2).toString(), '0.3');
  assert.equal(roundTo('2.5', { decimals: 0, mode: 'half-up' }).toString(), '3');
  assert.equal(roundTo('-2.5', { decimals: 0, mode: 'half-up' }).toString(), '-3');
  assert.equal(roundTo('2.5', { decimals: 0, mode: 'half-even' }).toString(), '2');
  assert.equal(roundTo('2.345', { decimals: 2, mode: 'half-up' }).toString(), '2.35');
  assert.equal(roundTo('2.349', { decimals: 2, mode: 'down' }).toString(), '2.34');
  assert.throws(() => dec(NaN), RangeError);
  assert.throws(() => roundTo(1, { decimals: -1, mode: 'half-up' }), RangeError);
  assert.deepEqual(['141425', '-922945', '512.67', '999', '1000'].map(amountText), ['141,425', '-922,945', '512.67', '999', '1,000']);
});

test('rounding: every mode at a half, below a half and on negative amounts', () => {
  const r = (x: string, mode: Parameters<typeof roundTo>[1]['mode'], decimals = 0) => roundTo(x, { decimals, mode }).toString();
  assert.deepEqual(['half-up', 'half-even', 'half-down', 'up', 'down'].map((m) => r('2.5', m as 'up')), ['3', '2', '2', '3', '2']);
  assert.deepEqual(['half-up', 'half-even', 'half-down', 'up', 'down'].map((m) => r('3.5', m as 'up')), ['4', '4', '3', '4', '3']);
  assert.deepEqual(['half-up', 'half-even', 'half-down', 'up', 'down'].map((m) => r('-2.5', m as 'up')), ['-3', '-2', '-2', '-3', '-2']);
  assert.equal(r('2.4999', 'half-up'), '2');
  assert.equal(r('0.125', 'half-even', 2), '0.12');
  assert.equal(r('1234.5678', 'half-up', 12), '1234.5678', 'more places than the number has: unchanged');
  assert.throws(() => roundTo(1, { decimals: 13, mode: 'half-up' }), RangeError);
  assert.throws(() => roundTo(1, { decimals: 1.5, mode: 'half-up' }), RangeError);
  assert.throws(() => roundTo(1, { decimals: 2, mode: 'nearest' as 'up' }), RangeError);
});

test('sums: exact over many small amounts where floats drift', () => {
  let float = 0;
  for (let i = 0; i < 1000; i++) float += 0.1;
  assert.notEqual(float, 100, 'binary floating point drifts');
  assert.equal(sum(Array.from({ length: 1000 }, () => '0.1')).toString(), '100');
  assert.equal(dec('1e3').toString(), '1000');
  assert.throws(() => dec(Infinity), RangeError);
});
