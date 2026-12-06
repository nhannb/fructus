import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePack } from '@fructus/engine';
import { exportPack, readPack } from './packs.ts';
import { duplicate } from './settings.ts';
import { templateOf } from './templates.ts';

const mine = { ...duplicate(templateOf('vn-maturity'), []), name: 'My bank', rules: { ...templateOf('vn-maturity').rules, taxPct: 5 } };

test('export: your templates as a valid pack, one rule each with its product details, ids unique', () => {
  const pack = exportPack([mine, { ...mine, id: 'own-vn-maturity!' }]);
  assert.ok(validatePack(pack).ok);
  assert.deepEqual(pack.rules.map((r) => r.id), ['own-vn-maturity', 'own-vn-maturity-2']);
  assert.deepEqual(Object.keys(pack), ['schemaVersion', 'rules']);
  assert.equal(pack.rules[0].tax.withheldPct, 5);
  assert.equal(pack.rules[0].status, 'community');
  assert.ok(!('depositInsurance' in pack.rules[0].product!), 'no insurance limit in a rule');
  assert.deepEqual(pack.rules[0].product!.terms, mine.terms);
  for (const k of ['terms', 'depositInsurance', 'localName', 'keywords', 'note']) assert.ok(!(k in pack.rules[0]), `${k} sits in product, not on the rule`);
});

test('import: a pack becomes templates of your own for review; same rules are spotted; round trip keeps the rules', () => {
  const r = readPack(JSON.stringify(exportPack([mine])), [mine]);
  assert.ok(r.ok);
  const [item] = r.value;
  assert.equal(item.template.id, 'own-own-vn-maturity');
  assert.equal(item.template.builtIn, false);
  assert.deepEqual(item.template.origin, { ruleId: 'own-vn-maturity', ruleVersion: 1, status: 'community', sources: [] });
  assert.equal(item.sameAs, 'My bank', 'the same rules as one of yours');
  assert.equal(item.template.rules.taxPct, 5);
  const builtInAgain = readPack(JSON.stringify(exportPack([{ ...templateOf('jp-super-teiki'), builtIn: false }])), []);
  assert.ok(builtInAgain.ok && builtInAgain.value[0].sameAs === templateOf('jp-super-teiki').name, 'built-ins are recognised, rounding default or not');
});

test('import: anything invalid is refused with the reason, nothing half-read', () => {
  const bad = readPack('{"schemaVersion":1,"rules":[{"id":"x"}],"presets":[]}', []);
  assert.equal(bad.ok, false);
  assert.match(String(!bad.ok && bad.errors), /version: required/);
  assert.equal(readPack('not json', []).ok, false);
});

test('import: a rule keeps its version on import, and wrong worked examples are counted for the review', () => {
  const pack = exportPack([mine]);
  pack.rules[0].version = 3;
  pack.rules[0].examples = [{ principal: '100000000', ratePct: '5.5', start: '2026-06-01', months: 12, asOf: '2027-06-01',
    expect: { expectedGross: '5500000', expectedNet: '1' } }];
  const r = readPack(JSON.stringify(pack), []);
  assert.ok(r.ok);
  assert.equal(r.value[0].template.version, 3, 'terms made with it record version 3');
  assert.equal(r.value[0].failedExamples, 1, 'expectedNet is 5,225,000, not 1');
  assert.equal(exportPack([r.value[0].template]).rules[0].version, 3, 'exported again under the same version');
  const two = { schemaVersion: 1, rules: [pack.rules[0], { ...pack.rules[0], version: 4, examples: undefined }] };
  const r2 = readPack(JSON.stringify(two), []);
  assert.ok(r2.ok);
  assert.deepEqual(r2.value.map((i) => i.template.version), [4], 'several versions of one rule: the newest becomes the template');
});

test('import: a pack from 0.4 or 0.5 (product fields at the top of a rule) is refused, saying where they moved', () => {
  const old = exportPack([mine]);
  const { product, ...rest } = old.rules[0];
  const r = readPack(JSON.stringify({ ...old, rules: [{ ...rest, ...product }] }), [mine]);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => /terms: moved to .*product\.terms/.test(e)), r.errors.join('\n'));
});
