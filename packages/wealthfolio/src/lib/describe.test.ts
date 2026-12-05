// Rules in words, and the pairs editor's parsing (describe.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe, formatPairs, parsePairs } from './describe.ts';
import { BUILT_IN, templateOf } from './templates.ts';

test('rules in words, and the pairs editor round-trips', () => {
  assert.equal(describe(templateOf('vn-maturity').rules),
    'Simple interest, actual/365, paid at maturity, no tax withheld. Breaking early pays the demand rate (0.1%) for the time held.');
  assert.match(describe(templateOf('jp-super-teiki').rules), /20\.315% tax withheld\. Breaking early pays 0\.2% at first, then a share of the rate: 50% from 6 months/);
  assert.match(describe(templateOf('us-cd').rules), /Daily compounding.*3 up to 12 months, 6 up to 36 months, 12 beyond/);
  assert.deepEqual(parsePairs('12:60, 6:50'), [[6, 50], [12, 60]]);
  assert.equal(parsePairs('6-50'), undefined);
  assert.equal(formatPairs([[6, 50], [12, 60]]), '6:50, 12:60');
  for (const t of BUILT_IN) assert.ok(describe(t.rules).endsWith('.'), t.id);
});
