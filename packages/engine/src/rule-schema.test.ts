// The interest rule language: schema version 1 validation (rule-schema.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { definitionOfRules, parsePack, rulesOfDefinition, validatePack, validateRule, type RuleDefinition } from './index.ts';

const rule = (): RuleDefinition => ({
  id: 'vn-maturity', version: 1, name: 'Term deposit, interest at maturity', status: 'community',
  calculation: { method: 'simple', dayCount: 'act365', payout: 'maturity' },
  tax: { withheldPct: 0 }, rounding: { decimals: 0, mode: 'half-up' }, earlyWithdrawal: { kind: 'demand', rate: 0.1 }
});
const errorsOf = (x: unknown) => {
  const v = validateRule(x);
  return v.ok ? [] : v.errors;
};

test('validation: unknown fields, unsupported methods and bad values are refused, with a path', () => {
  assert.deepEqual(errorsOf(rule()), []);
  assert.match(errorsOf({ ...rule(), script: 'alert(1)' }).join(), /rule\.script: not a known field/);
  assert.match(errorsOf({ ...rule(), calculation: { ...rule().calculation, method: 'rule-of-78' } }).join(), /calculation\.method: one of/);
  for (const method of ['simple-interest', 'compound-interest'])
    assert.match(errorsOf({ ...rule(), calculation: { ...rule().calculation, method } }).join(), /calculation\.method: one of simple, compound/);
  assert.match(errorsOf({ ...rule(), calculation: { ...rule().calculation, compounding: 'daily' } }).join(), /only for compound/);
  assert.match(errorsOf({ ...rule(), calculation: { method: 'compound', dayCount: 'act365', payout: 'maturity' } }).join(), /compounding: one of/);
  assert.match(errorsOf({ ...rule(), earlyWithdrawal: { kind: 'lottery' } }).join(), /earlyWithdrawal\.kind/);
  assert.match(errorsOf({ ...rule(), earlyWithdrawal: { kind: 'demand', rate: 500 } }).join(), /rate: a number from 0 to 100/);
  assert.match(errorsOf({ ...rule(), tax: { withheldPct: '10' } }).join(), /withheldPct/);
  assert.match(errorsOf({ ...rule(), rounding: { decimals: 2.5, mode: 'half-up' } }).join(), /decimals: a whole number/);
  assert.match(errorsOf({ ...rule(), id: 'Has Spaces' }).join(), /id: an id/);
  assert.match(errorsOf({ ...rule(), access: { early: 'sometimes' } }).join(), /access\.early: one of/);
  assert.match(errorsOf({ ...rule(), access: { early: 'allowed', noticeDays: 1.5 } }).join(), /noticeDays/);
  assert.deepEqual(errorsOf({ ...rule(), access: { early: 'allowed', noticeDays: 7 } }), []);
  assert.match(errorsOf({ ...rule(), sources: [{ title: 'x', url: 'javascript:alert(1)' }] }).join(), /https/);
  const { earlyWithdrawal: _, ...missing } = rule();
  assert.match(errorsOf(missing).join(), /earlyWithdrawal: required/);
  assert.match(errorsOf(JSON.parse('{"__proto__": {"polluted": true}}')).join(), /__proto__: not a known field/);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('packs: schema version, unique rule versions, only schemaVersion and rules, size and JSON checked first', () => {
  const pack = { schemaVersion: 1, rules: [rule()] };
  assert.ok(validatePack(pack).ok);
  assert.match(String((validatePack({ ...pack, schemaVersion: 2 }) as { errors: string[] }).errors), /schemaVersion/);
  assert.match(String((validatePack({ ...pack, rules: [rule(), rule()] }) as { errors: string[] }).errors), /vn-maturity@1 twice/);
  assert.ok(validatePack({ ...pack, rules: [rule(), { ...rule(), version: 2 }] }).ok, 'two versions of one rule');
  assert.match(String((validatePack({ ...pack, presets: [] }) as { errors: string[] }).errors), /pack\.presets: not a known field/);
  assert.match(String((validatePack({ ...pack, jurisdiction: 'VN' }) as { errors: string[] }).errors), /pack\.jurisdiction: not a known field/);
  assert.match(errorsOf({ ...rule(), jurisdiction: 'VN' }).join(), /rule\.jurisdiction: not a known field/);
  assert.match(String((validatePack({ rules: [] }) as { errors: string[] }).errors), /schemaVersion: required/);
  assert.match(String((parsePack('{nope') as { errors: string[] }).errors), /not JSON/);
  assert.match(String((parsePack('x'.repeat(300_000)) as { errors: string[] }).errors), /larger than/);
  assert.ok(parsePack(JSON.stringify(pack)).ok);
});

test('product metadata in its own block: names, keywords, usual terms, note; checked, never calculated', () => {
  const product = { localName: 'Tiền gửi có kỳ hạn', keywords: ['FD', 'lãi cuối kỳ'], terms: [12, 6], note: 'Varies by bank.' };
  assert.deepEqual(errorsOf({ ...rule(), product }), []);
  assert.deepEqual(errorsOf({ ...rule(), product: {} }), []);
  assert.deepEqual(rulesOfDefinition({ ...rule(), product }), rulesOfDefinition(rule()), 'metadata never reaches the calculation');
  const p = (x: object) => errorsOf({ ...rule(), product: x }).join();
  assert.match(p({ keywords: ['', 'x'.repeat(61)] }), /product\.keywords\[0\][\s\S]*product\.keywords\[1\]/);
  assert.match(p({ terms: [] }), /product\.terms: at least one/);
  assert.match(p({ terms: [0, 1.5] }), /product\.terms\[0\][\s\S]*product\.terms\[1\]/);
  const removed = /depositInsurance: removed: deposit-insurance limits are not part of a rule/;
  assert.match(p({ depositInsurance: { limit: '1', currency: 'VND' } }), removed);
  assert.match(errorsOf({ ...rule(), depositInsurance: { limit: '1', currency: 'VND' } }).join(), removed);
  assert.equal(errorsOf({ ...rule(), product: { depositInsurance: {} } }).length, 1, 'one error, not also "not a known field"');
  assert.match(p({ status: 'verified' }), /product\.status: not a known field/);
  assert.match(errorsOf({ ...rule(), product: [] }).join(), /product: an object/);
});

test('product fields at the top of a rule (the 0.4 and 0.5 layout) are refused, saying where they moved', () => {
  const errors = errorsOf({ ...rule(), terms: [12], localName: 'Festgeld', note: 'x' });
  assert.deepEqual(errors, ['rule.localName: moved to rule.product.localName', 'rule.terms: moved to rule.product.terms', 'rule.note: moved to rule.product.note']);
});

test('validation: examples need real dates; a share of the term is at most 100%; text and list limits', () => {
  const ex = { principal: '1000', ratePct: '5', start: '2026-02-30', months: 12, asOf: '2027-01-01', expect: {} };
  assert.match(errorsOf({ ...rule(), examples: [ex] }).join(), /examples\[0\]\.start: a calendar date/);
  assert.deepEqual(errorsOf({ ...rule(), examples: [{ ...ex, start: '2028-02-29' }] }), []);
  const tiered = (by: string, from: number) => ({ ...rule(), earlyWithdrawal: { kind: 'tiered', by, floorRate: 0, steps: [{ from, keepPct: 50 }] } });
  assert.match(errorsOf(tiered('share', 150)).join(), /steps\[0\]\.from: a number from 0 to 100/);
  assert.deepEqual(errorsOf(tiered('months', 150)), []);
  assert.match(errorsOf({ ...rule(), name: 'x'.repeat(2001) }).join(), /name: text, 1 to 2000 characters/);
  assert.match(errorsOf({ ...rule(), limitations: Array(51).fill('x') }).join(), /limitations: a list of at most 50/);
  assert.match(errorsOf({ ...rule(), version: 0 }).join(), /version: a whole number from 1/);
  assert.match(errorsOf([]).join(), /rule: an object/);
  assert.match(errorsOf({ ...rule(), examples: [{ ...ex, start: '2026-01-01', principal: '-5' }] }).join(), /principal: a decimal string above 0/);
  assert.match(errorsOf({ ...rule(), examples: [{ ...ex, start: '2026-01-01', principal: '0' }] }).join(), /principal: a decimal string above 0/);
  assert.match(errorsOf({ ...rule(), examples: [{ ...ex, start: '2026-01-01', ratePct: '-1' }] }).join(), /ratePct: a decimal string, 0 or more/);
  assert.deepEqual(errorsOf({ ...rule(), examples: [{ ...ex, start: '2026-01-01', expect: { earlyWithdrawalNet: '-922945' } }] }), [], 'an expected figure may be negative');
});

test('rules and definitions convert both ways for every calculation method', () => {
  for (const calculation of [
    { method: 'simple', dayCount: 'act365', payout: 'maturity' },
    { method: 'simple', dayCount: '30/360', payout: 'quarterly' },
    { method: 'compound', compounding: 'daily', dayCount: 'act360', payout: 'maturity' },
    { method: 'compound', compounding: 'monthly', dayCount: 'act365', payout: 'annual' }
  ] as RuleDefinition['calculation'][]) {
    const r: RuleDefinition = { ...rule(), calculation };
    const back = definitionOfRules(rulesOfDefinition(r), { id: r.id, version: r.version, name: r.name });
    assert.deepEqual(back.calculation, r.calculation);
    assert.deepEqual(rulesOfDefinition(back), rulesOfDefinition(r));
    assert.ok(validateRule(back).ok);
  }
});
