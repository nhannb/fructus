// The rules editor's JSON view (rules-json.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rulesFromJson, rulesToJson } from './rules-json.ts';
import { BUILT_IN } from './templates.ts';

test('every built-in template round-trips through the JSON view', () => {
  for (const t of BUILT_IN) {
    const back = rulesFromJson(rulesToJson(t.rules));
    assert.ok(back.ok, t.id);
    assert.deepEqual(back.rules, { rounding: { decimals: 0, mode: 'half-up' }, ...t.rules }, t.id);
  }
});

test('the JSON view has no product details, and takes a rule or a one-rule pack', () => {
  const json = JSON.parse(rulesToJson(BUILT_IN[0].rules));
  for (const k of ['id', 'version', 'name', 'status']) assert.ok(!(k in json), k);
  const rule = { id: 'x', version: 2, name: 'X', status: 'verified', ...json };
  assert.ok(rulesFromJson(JSON.stringify(rule)).ok);
  assert.ok(rulesFromJson(JSON.stringify({ schemaVersion: 1, rules: [rule] })).ok);
  assert.ok(!rulesFromJson(JSON.stringify({ schemaVersion: 1, rules: [rule, rule] })).ok);
});

test('bad JSON says what is wrong, with a path', () => {
  const bad = rulesFromJson('{"calculation": {"method": "simple-interest", "dayCount": "act999", "payout": "maturity"}}');
  assert.ok(!bad.ok);
  assert.ok(bad.errors.some((e) => e.startsWith('calculation.dayCount')), bad.errors.join('\n'));
  assert.ok(bad.errors.some((e) => e === 'earlyWithdrawal: required'), bad.errors.join('\n'));
  assert.match((rulesFromJson('{') as { errors: string[] }).errors[0], /^Not JSON/);
});

test('demand and none stay as written: shorthand in the JSON, not expanded', () => {
  const json = JSON.parse(rulesToJson(BUILT_IN[0].rules));
  for (const early of [{ kind: 'demand', rate: 0.3 }, { kind: 'none' }]) {
    const pasted = rulesFromJson(JSON.stringify({ ...json, earlyWithdrawal: early }));
    assert.ok(pasted.ok);
    assert.deepEqual(pasted.rules.early, early);
    assert.deepEqual(JSON.parse(rulesToJson(pasted.rules)).earlyWithdrawal, early);
  }
});
