// Captures what a released add-on stores, and the figures it shows, as a fixture for the upgrade tests
// (src/lib/stored-fixtures.test.ts). Run it against a checkout of the release, so the data and the figures come from
// that release's own code:
//
//   git worktree add --detach /tmp/rel v0.6.0 && ln -s /tmp/rel/packages/engine /tmp/rel/node_modules/@fructus/engine
//   node packages/wealthfolio/scripts/capture-stored.ts /tmp/rel src/lib/fixtures/stored-0.6.0.json
//
// It drives the release's own functions (firstSettings, duplicate, withSnapshot, renew, …) through one scenario: a
// term on a built-in template, a renewed term, a term with Custom rules and a term on an own template. Releases from
// 0.4.0 on share these functions; 0.1.0's fixture was captured once with a script of its own.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [root, out] = process.argv.slice(2);
if (!root || !out) throw new Error('Usage: capture-stored.ts <release checkout> <out.json>');
const lib = (f: string) => import(join(resolve(root), 'packages/wealthfolio/src/lib', f));
const { firstSettings, duplicate, saveOwnTemplate, withSnapshot, rulesFor, CUSTOM } = await lib('settings.ts');
const { templateOf } = await lib('templates.ts');
const { figures, schedule } = await lib('engine.ts');
const { renew } = await lib('renewal.ts');
const version: string = (await import(join(resolve(root), 'packages/wealthfolio/package.json'), { with: { type: 'json' } })).default.version;

const settings = firstSettings();
settings.defaultTemplate = 'vn-maturity';
const jp = templateOf('jp-super-teiki');
const own = { ...duplicate(jp, []), name: 'My Japanese bank', rules: { ...jp.rules, taxPct: 15 } };
// Releases before 0.6 kept a deposit-insurance limit on each template.
if ('insured' in templateOf('vn-maturity')) own.insured = { limit: 5_000_000, currency: 'JPY' };
settings.ownTemplates = saveOwnTemplate([], own);

const fields = (bank: string) => ({ bank });
const onTemplate = (t: object) => withSnapshot(t, settings.ownTemplates);
const first = onTemplate({ id: 'renewed', accountId: 'acc-vnd', amount: 50_000_000, rate: 6, start: '2024-09-15', months: 6, templateId: 'vn-maturity', fields: fields('Bank B'), history: [] });
const terms = [
  onTemplate({ id: 'template', accountId: 'acc-vnd', amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12, templateId: 'vn-maturity', fields: fields('Bank A'), history: [] }),
  renew(first, 'all', rulesFor(first, settings), { paid: 1_480_000 }),
  { id: 'custom', accountId: 'acc-vnd', amount: 200_000_000, rate: 7, start: '2026-01-10', months: 24, templateId: CUSTOM, fields: fields('Bank C'), history: [],
    rules: { compounding: 'monthly', dayCount: 'act365', payout: 'monthly', taxPct: 5, early: { kind: 'penaltyMonths', months: 3 } } },
  onTemplate({ id: 'own', accountId: 'acc-jpy', amount: 10_000_000, rate: 0.5, start: '2026-04-01', months: 36, templateId: own.id, fields: fields('Bank D'), history: [] })
];

const days = ['2026-09-01', '2026-12-08', '2027-06-30'];
const shown = Object.fromEntries(terms.map((t) => {
  const rules = rulesFor(t, settings);
  return [t.id, {
    figures: Object.fromEntries(days.map((d) => {
      const f = figures(t, d, rules);
      return [d, { due: f.due, earned: f.earned, earnedNet: f.earnedNet, atMaturity: f.atMaturity, atMaturityNet: f.atMaturityNet, ifBrokenToday: f.ifBrokenToday }];
    })),
    schedule: schedule(t, rules).map((p: { date: string; gross: number; net: number }) => ({ date: p.date, gross: p.gross, net: p.net }))
  }];
}));

// What the add-on writes to its storage: the two keys, as strings.
writeFileSync(out, JSON.stringify({ version, settings: JSON.stringify(settings), terms: JSON.stringify(terms), shown }, null, 2) + '\n');
console.log(`${out}: ${version}, ${terms.length} terms`);
