// Comparing a term's figures under two sets of rules (compare.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRules } from './compare.ts';
import { BUILT_IN, templateOf } from './templates.ts';

test('comparing rules for a term: what moving it to other rules changes', () => {
  const t = { id: 't', accountId: 'a', amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12, templateId: 'de-festgeld' };
  const v1 = { ...templateOf('de-festgeld').rules, access: undefined };
  const rows = compareRules(t, v1, templateOf('de-festgeld').rules, '2026-12-05', 'EUR');
  const early = rows.find((r) => r.label.startsWith('If withdrawn'))!;
  assert.equal(early.changed, true);
  assert.match(early.after, /not allowed/);
  assert.equal(rows.find((r) => r.label.startsWith('Interest at maturity'))!.changed, false);
  assert.ok(rows.some((r) => r.label === 'Rules' && /No withdrawal before maturity/.test(r.after)));
  assert.ok(BUILT_IN.length > 0);
});
