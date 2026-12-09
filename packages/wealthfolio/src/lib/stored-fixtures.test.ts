// Upgrades from every released version, on data each release really wrote (fixtures/stored-<version>.json, captured
// with that release's own code by scripts/capture-stored.ts). Today's add-on must read it, show exactly the figures
// that release showed, and save it in a form it reads back unchanged.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { figures, schedule } from './engine.ts';
import { CUSTOM, load, rulesFor } from './settings.ts';

interface Fixture {
  version: string;
  settings: string;
  terms: string;
  shown: Record<string, { figures: Record<string, Record<string, unknown>>; schedule: { date: string; gross: number; net: number }[] }>;
}

const dir = new URL('./fixtures/', import.meta.url);
const fixtures: Fixture[] = readdirSync(dir).filter((f) => /^stored-.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));

test('there is a fixture for every release that stored data', () => {
  assert.deepEqual(fixtures.map((f) => f.version).sort(), ['0.1.0', '0.4.0', '0.5.0', '0.6.0', '0.6.0-beta.1', '0.7.0', '0.8.0']);
});

for (const fx of fixtures) {
  test(`stored by ${fx.version}: read with every figure unchanged, then saved and read back as it is`, () => {
    const l = load(fx.settings, fx.terms);
    assert.deepEqual(l.terms.map((t) => t.id), JSON.parse(fx.terms).map((t: { id: string }) => t.id), 'every term kept');
    for (const t of l.terms) {
      const rules = rulesFor(t, l.settings);
      for (const [day, was] of Object.entries(fx.shown[t.id].figures)) {
        const f = figures(t, day, rules);
        assert.deepEqual(Object.fromEntries(Object.keys(was).map((k) => [k, f[k as keyof typeof f]])), was, `${t.id} on ${day}`);
      }
      assert.deepEqual(schedule(t, rules).map((p) => ({ date: p.date, gross: p.gross, net: p.net })), fx.shown[t.id].schedule, `${t.id}: payments`);
    }
    const again = load(JSON.stringify(l.settings), JSON.stringify(l.terms));
    assert.deepEqual(again.settings, l.settings, 'settings saved after the upgrade read back the same');
    assert.deepEqual(again.terms, l.terms, 'terms saved after the upgrade read back the same');
    assert.equal(again.upgraded, false, 'nothing left to upgrade');
  });
}

test('0.1.0: the country preset with an override becomes a template of your own; bank and note become fields', () => {
  const l = load(fixtures.find((f) => f.version === '0.1.0')!.settings, fixtures.find((f) => f.version === '0.1.0')!.terms);
  assert.ok(l.upgraded);
  assert.equal(l.settings.ownTemplates.length, 1);
  assert.equal(l.settings.defaultTemplate, l.settings.ownTemplates[0].id);
  assert.equal(l.settings.ownTemplates[0].rules.taxPct, 5, 'the override is kept');
  assert.deepEqual([l.settings.lateAfterDays, l.settings.recordInterest], [10, true]);
  const byId = new Map(l.terms.map((t) => [t.id, t]));
  assert.deepEqual(byId.get('preset')!.fields, { bank: 'Bank A', note: 'Online' });
  assert.equal(byId.get('own-rules')!.templateId, CUSTOM);
  assert.equal(byId.get('renewed')!.history!.length, 1);
});

test('0.4.0 and 0.5.0: an own template\'s insured limit moves to settings, per currency', () => {
  for (const v of ['0.4.0', '0.5.0']) {
    const fx = fixtures.find((f) => f.version === v)!;
    const l = load(fx.settings, fx.terms);
    assert.ok(l.upgraded, v);
    assert.deepEqual(l.settings.insuranceLimits, { JPY: 5_000_000 }, v);
    assert.ok(l.settings.ownTemplates.every((t) => !('insured' in t)), v);
  }
});
