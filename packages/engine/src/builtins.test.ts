// The built-in rule library (rules/*.json, builtins.ts) and the executable examples in it (examples.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILT_IN_PACKS, BUILT_IN_PRESETS, BUILT_IN_RULES, definitionOfRules, findRule, rulesOfDefinition, runExamples, validateRule } from './index.ts';

test('built-ins: 13 packs, 22 rules (old versions kept), 20 presets, all valid, every preset finds its rule', () => {
  assert.equal(BUILT_IN_PACKS.length, 13);
  assert.equal(BUILT_IN_RULES.length, 22);
  assert.equal(findRule('de-festgeld', 1)!.access, undefined, 'version 1 stays, for deposits made with it');
  assert.deepEqual(findRule('de-festgeld', 2)!.access, { early: 'not-allowed' });
  assert.equal(BUILT_IN_PRESETS.find((p) => p.id === 'gb-fixed-rate-bond')!.rule.version, 2);
  assert.equal(BUILT_IN_PRESETS.length, 20);
  for (const p of BUILT_IN_PRESETS) assert.ok(findRule(p.rule.id, p.rule.version), p.id);
  assert.ok(BUILT_IN_RULES.every((r) => r.status !== 'verified' || r.sources?.length), 'verified rules cite sources');
});

test('built-ins: every example in every rule file comes out as written', () => {
  const checks = BUILT_IN_RULES.flatMap(runExamples);
  for (const c of checks) assert.equal(c.actual, c.expected, `${c.rule} examples[${c.index}].${c.figure}`);
  assert.ok(BUILT_IN_RULES.every((r) => r.examples?.length), 'every built-in rule has at least one example');
  assert.ok(checks.length >= 80);
});

test('examples: a wrong figure is reported, not thrown', () => {
  const r = structuredClone(findRule('vn-maturity', 1)!);
  r.examples = [{ principal: '100000000', ratePct: '5.5', start: '2026-06-01', months: 12, asOf: '2027-06-01', expect: { expectedGross: '5500001' } }];
  assert.deepEqual(runExamples(r), [{ rule: 'vn-maturity@1', index: 0, figure: 'expectedGross', expected: '5500001', actual: '5500000', ok: false }]);
});

test('built-ins: rules and definitions convert both ways', () => {
  for (const r of BUILT_IN_RULES) {
    const back = definitionOfRules(rulesOfDefinition(r), { id: r.id, version: r.version, name: r.name });
    assert.deepEqual(back.calculation, r.calculation, r.id);
    assert.deepEqual(rulesOfDefinition(back), rulesOfDefinition(r), r.id);
    assert.ok(validateRule(back).ok, r.id);
  }
});
