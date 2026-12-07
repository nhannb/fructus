import assert from 'node:assert/strict';
import { test } from 'node:test';
import { figures } from './engine.ts';
import {
  checkField, CUSTOM, DEFAULT_FIELDS, duplicate, fieldId, firstSettings, load, newerRule, resolved, ruleRefOf, rulesFor, saveOwnTemplate,
  templateList, upgradeRule, usage, withSnapshot
} from './settings.ts';
import { BUILT_IN, templateOf } from './templates.ts';

const old = (o: Record<string, unknown>) => ({ id: 't1', accountId: 'a', amount: 1_000_000, rate: 6, start: '2026-01-01', months: 12, ...o });

test('first visit: nothing stored; every built-in in the list, Generic for new terms, Bank and Note fields', () => {
  const l = load(null, null);
  assert.equal(l.first, true);
  assert.equal(l.upgraded, false);
  assert.deepEqual(l.settings.selection, { templates: [] });
  assert.equal(l.settings.defaultTemplate, 'generic');
  assert.deepEqual(l.settings.fields, DEFAULT_FIELDS);
  assert.equal(l.settings.calendarMonths, 12);
});

test('upgrade from 0.1, preset unchanged: the built-in it matches; bank and note become fields; settings kept', () => {
  const l = load(JSON.stringify({ preset: 'VN', rules: {}, lateAfterDays: 3, recordInterest: true }),
    JSON.stringify([old({ bank: 'Bank A', note: 'n' })]));
  assert.equal(l.upgraded, true);
  assert.equal(l.first, false);
  assert.equal(l.settings.defaultTemplate, 'vn-maturity');
  assert.deepEqual(l.settings.selection, { templates: ['vn-maturity', 'vn-monthly'] }, 'the old preset’s country, as its templates');
  assert.equal(l.settings.lateAfterDays, 3);
  assert.equal(l.settings.recordInterest, true);
  assert.equal(l.settings.onboarded, true);
  assert.deepEqual(l.terms[0].fields, { bank: 'Bank A', note: 'n' });
  assert.equal(l.terms[0].templateId, 'vn-maturity');
  assert.equal(l.terms[0].rules, undefined);
});

test('upgrade from 0.1, rules changed or a built-in that moved on: your own template with the old rules, figures unchanged', () => {
  const tweaked = load(JSON.stringify({ preset: 'VN', rules: { taxPct: 5 } }), JSON.stringify([old({})]));
  const own = tweaked.settings.ownTemplates[0];
  assert.equal(own.builtIn, false);
  assert.equal(own.rules.taxPct, 5);
  assert.equal(tweaked.terms[0].templateId, own.id);
  // Japan's 0.1 preset broke early at the demand rate; the built-in now uses a schedule: keep the old one.
  const jp = load(JSON.stringify({ preset: 'JP', rules: {} }), JSON.stringify([old({})]));
  assert.deepEqual(rulesFor(jp.terms[0], jp.settings).early, { kind: 'demand', rate: 0.2 });
});

test('upgrade from 0.1: a term with its own rules becomes Custom, the overrides over the old effective rules', () => {
  const l = load(JSON.stringify({ preset: 'VN', rules: {} }), JSON.stringify([old({ rules: { compounding: 'monthly' } })]));
  assert.equal(l.terms[0].templateId, CUSTOM);
  assert.equal(rulesFor(l.terms[0], l.settings).compounding, 'monthly');
  assert.equal(rulesFor(l.terms[0], l.settings).early.kind, 'demand');
});

test('stored v2 is read as it is; junk terms and fields are dropped; unknown months fall back', () => {
  const s = { ...firstSettings(), calendarMonths: 7, fields: [{ id: 'x', label: 'X', type: 'text', column: true }, null] };
  const l = load(JSON.stringify(s), JSON.stringify([old({ templateId: 'jp-super-teiki', fields: { x: '1' } }), { id: 'bad' }, null]));
  assert.equal(l.upgraded, true, 'a term without a rule snapshot gets one, saved back once');
  assert.equal(l.terms.length, 1);
  assert.equal(load(JSON.stringify(s), JSON.stringify(l.terms)).upgraded, false, 'then it is read as it is');
  assert.equal(l.settings.calendarMonths, 12);
  assert.deepEqual(l.settings.fields.map((f) => f.id), ['x']);
  assert.deepEqual(load('nope', 'nope').terms, []);
});

test('closed terms and renewal-period snapshots survive storage loading', () => {
  const stored = old({
    templateId: 'generic',
    closedAt: '2026-12-01',
    closedInterest: 100,
    closedInterestBasis: 'actual',
    history: [{ start: '2025-01-01', months: 12, amount: 1_000_000, rate: 5, paid: 50_000, rolloverBasis: 'actual', rolledOverInterest: 50_000 }]
  });
  const [term] = load(JSON.stringify(firstSettings()), JSON.stringify([stored])).terms;
  assert.equal(term.closedAt, '2026-12-01');
  assert.equal(term.closedInterest, 100);
  assert.equal(term.closedInterestBasis, 'actual');
  assert.equal(term.history?.[0].rolloverBasis, 'actual');
});

test('rules: from the template, or Custom; a deleted own template falls back to Generic; resolved for the engine', () => {
  const s = { ...firstSettings(), ownTemplates: [{ ...BUILT_IN[0], id: 'mine', builtIn: false, rules: { ...BUILT_IN[0].rules, taxPct: 10 } }] };
  const t = { id: 'a', accountId: 'a', amount: 1_000_000, rate: 10, start: '2026-01-01', months: 12, templateId: 'mine' };
  assert.equal(rulesFor(t, s).taxPct, 10);
  assert.equal(rulesFor({ ...t, templateId: 'gone' }, s).taxPct, 0);
  const [r] = resolved([t], s);
  assert.equal(figures(r, '2027-01-01', BUILT_IN[0].rules).atMaturityNet, 90_000, '10% tax from the template');
});

test('template list: the selection, your own, and any built-in still used; usage blocks deletion; duplicates are yours', () => {
  const s = { ...firstSettings(), selection: { templates: ['vn-maturity', 'vn-monthly'] } };
  const ids = templateList(s, [{ id: 'x', accountId: 'a', amount: 1, rate: 1, start: '2026-01-01', months: 1, templateId: 'us-cd' }]).map((t) => t.id);
  assert.deepEqual(ids, ['generic', 'generic-compound', 'vn-maturity', 'vn-monthly', 'us-cd']);
  assert.equal(usage('us-cd', [{ id: 'x', accountId: 'a', amount: 1, rate: 1, start: '2026-01-01', months: 1, templateId: 'us-cd' }]), 1);
  const d = duplicate(templateOf('us-cd'), []);
  assert.equal(d.builtIn, false);
  assert.equal(d.id, 'own-us-cd');
  assert.equal(duplicate(templateOf('us-cd'), [d]).id, 'own-us-cd-2');
  d.rules.taxPct = 30;
  assert.equal(templateOf('us-cd').rules.taxPct, 0, 'the copy does not share rules with the built-in');
});

test('fields: ids from labels, values checked by type, empty allowed', () => {
  assert.equal(fieldId('Certificate no.', DEFAULT_FIELDS), 'certificate-no');
  assert.equal(fieldId('Bank', DEFAULT_FIELDS), 'bank-2');
  assert.equal(fieldId('定期', DEFAULT_FIELDS), 'field');
  const num = { id: 'n', label: 'No.', type: 'number' as const, column: false };
  assert.equal(checkField(num, '1,234'), undefined);
  assert.match(checkField(num, 'abc')!, /number/);
  assert.match(checkField({ ...num, type: 'date' }, '2026-02-30')!, /date/);
  assert.match(checkField({ ...num, type: 'choice', options: ['A', 'B'] }, 'C')!, /one of A, B/);
  assert.equal(checkField(num, '  '), undefined);
});

test('invariant: a term keeps the rule version it was made with; a newer built-in rule does not change its figures', () => {
  const s = firstSettings();
  const [t] = load(JSON.stringify(s), JSON.stringify([old({ templateId: 'vn-maturity' })])).terms;
  assert.deepEqual([t.snapshot!.ruleId, t.snapshot!.ruleVersion], ['vn-maturity', 1]);
  assert.deepEqual(ruleRefOf(t, s), { id: 'vn-maturity', version: 1 });
  // A term made under an older version of the rule, whose rules differed: its own snapshot wins.
  const older = { ...t, snapshot: { ...t.snapshot!, ruleVersion: 0, rules: { ...t.snapshot!.rules, taxPct: 10 } } };
  assert.equal(rulesFor(older, s).taxPct, 10);
  assert.equal(figures(resolved([older], s)[0], '2027-01-01', BUILT_IN[0].rules).atMaturityNet, 54_000, 'the old rules, not the current ones');
  assert.deepEqual(newerRule(older), { from: 0, to: 1 });
  assert.equal(newerRule(t), undefined);
  assert.equal(load(JSON.stringify(s), JSON.stringify([older])).terms[0].snapshot!.rules.taxPct, 10, 'loading keeps it');
  // A new template means a new snapshot; Custom terms have none (their rules are their own).
  assert.equal(withSnapshot({ ...older, templateId: 'jp-super-teiki' }).snapshot!.ruleId, 'jp-super-teiki');
  assert.equal(withSnapshot({ ...older, templateId: CUSTOM }).snapshot, undefined);
  assert.equal(ruleRefOf({ ...t, templateId: CUSTOM, snapshot: undefined }, s), undefined);
  assert.equal(duplicate(templateOf('vn-maturity'), []).rule, undefined, 'a copy is yours, not the engine rule');
});

test('inflation: kept per currency when sane, dropped otherwise', () => {
  const s = { ...firstSettings(), inflation: { VND: 3.5, usd: 2, EUR: 500, GBP: 'x' } };
  assert.deepEqual(load(JSON.stringify(s), '[]').settings.inflation, { VND: 3.5 });
  assert.equal(load(JSON.stringify(firstSettings()), '[]').settings.inflation, undefined);
});

test('cash reserves: keep valid per-account amounts and drop invalid values', () => {
  const s = { ...firstSettings(), cashReserves: { cashA: 100, cashB: 0, cashC: -1, cashD: '5', '': 10 } };
  assert.deepEqual(load(JSON.stringify(s), '[]').settings.cashReserves, { cashA: 100 });
  assert.equal(load(JSON.stringify(firstSettings()), '[]').settings.cashReserves, undefined);
});

test('invariant: editing your own (or an imported) template never changes the terms already made with it', () => {
  const mine = { ...duplicate(templateOf('vn-maturity'), []), rules: { ...templateOf('vn-maturity').rules, taxPct: 5 } };
  let own = saveOwnTemplate([], mine);
  assert.equal(own[0].version, 1);
  const s = { ...firstSettings(), ownTemplates: own };
  // Stored before own templates had snapshots: loading gives the term one of the template as it is now.
  const loaded = load(JSON.stringify(s), JSON.stringify([old({ templateId: mine.id })]));
  assert.equal(loaded.upgraded, true, 'saved back once with its new snapshot');
  const [t] = loaded.terms;
  assert.deepEqual([t.snapshot!.ruleId, t.snapshot!.ruleVersion, t.snapshot!.rules.taxPct], [mine.id, 1, 5]);
  assert.deepEqual(ruleRefOf(t, s), { id: mine.id, version: 1 });
  // The template is edited: same rules keep the version; changed rules raise it.
  assert.equal(saveOwnTemplate(own, { ...own[0], name: 'Renamed' })[0].version, 1);
  own = saveOwnTemplate(own, { ...own[0], rules: { ...own[0].rules, taxPct: 20 } });
  assert.equal(own[0].version, 2);
  const s2 = { ...s, ownTemplates: own };
  assert.equal(rulesFor(t, s2).taxPct, 5, 'the term keeps the rules it was made with');
  assert.equal(figures(resolved([t], s2)[0], '2027-01-01', BUILT_IN[0].rules).atMaturityNet, 57_000, '6% on 1,000,000 less 5% tax');
  assert.deepEqual(newerRule(t, own), { from: 1, to: 2 });
  const moved = upgradeRule(t, own);
  assert.equal(rulesFor(moved, s2).taxPct, 20, 'moving to the new version is an explicit step');
  assert.equal(newerRule(moved, own), undefined);
  // A new term on the edited template takes the current version.
  assert.equal(withSnapshot({ ...t, id: 't2', snapshot: undefined }, own).snapshot!.ruleVersion, 2);
  // A template that is gone: the term keeps its snapshot rather than falling back to Generic.
  assert.equal(rulesFor(withSnapshot(t, []), { ...s, ownTemplates: [] }).taxPct, 5);
});

test('stored selections of whole countries (test builds) become the countries’ templates', () => {
  const s = { ...firstSettings(), selection: { countries: ['JP', 'XX'], templates: ['us-cd', 'gone'] } };
  assert.deepEqual(load(JSON.stringify(s), '[]').settings.selection, { templates: ['jp-super-teiki', 'jp-super-teiki-3y', 'us-cd'] });
  assert.deepEqual(load(JSON.stringify({ ...firstSettings(), selection: { countries: [], templates: [] } }), '[]').settings.selection, { templates: [] });
});

test('limits an own template carried (0.5 and earlier) move to settings, per currency; the template loses them', () => {
  const own = (id: string, insured?: object) => ({ ...duplicate(templateOf('vn-maturity'), []), id, ...(insured ? { insured } : {}) });
  const stored = { ...firstSettings(), ownTemplates: [own('a', { limit: 200_000_000, currency: 'VND' }), own('b', { limit: 150_000_000, currency: 'VND' }),
    own('c', { limit: 50_000, currency: 'THB' }), own('d', { limit: 'x', currency: 'VND' }), own('e')] };
  const l = load(JSON.stringify(stored), '[]');
  assert.deepEqual(l.settings.insuranceLimits, { VND: 150_000_000, THB: 50_000 }, 'the smaller of two in one currency; junk dropped');
  assert.ok(l.settings.ownTemplates.every((t) => !('insured' in t)));
  assert.ok(l.upgraded, 'saved back without them');
  const kept = load(JSON.stringify({ ...stored, insuranceLimits: { VND: 1_000, bad: 5, USD: -1 } }), '[]');
  assert.deepEqual(kept.settings.insuranceLimits, { VND: 1_000, THB: 50_000 }, 'a stored setting wins over a template');
  const none = load(JSON.stringify(firstSettings()), '[]');
  assert.equal(none.settings.insuranceLimits, undefined);
  assert.equal(none.upgraded, false);
});
