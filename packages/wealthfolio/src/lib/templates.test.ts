import assert from 'node:assert/strict';
import { test } from 'node:test';
import { figures, monthsHeld, type Term } from './engine.ts';
import { available, BUILT_IN, isGeneric, sameRules, templateOf } from './templates.ts';

const rulesOf = (id: string) => templateOf(id).rules;
const term = (o: Partial<Term> = {}): Term => ({ id: 't', accountId: 'a', amount: 1_000_000, rate: 1, start: '2026-01-01', months: 36, ...o });

test('every built-in template is complete: rules, usual terms, insurance in a currency code; the newest rule versions', () => {
  const ids = new Set<string>();
  for (const t of BUILT_IN) {
    assert.ok(!ids.has(t.id), `duplicate ${t.id}`);
    ids.add(t.id);
    assert.ok(t.builtIn && t.name && t.note, t.id);
    assert.ok(t.rules.compounding && t.rules.dayCount && t.rules.payout && t.rules.taxPct >= 0 && t.rules.early, t.id);
    assert.ok(t.terms.length && t.terms.every((m) => Number.isInteger(m) && m > 0), t.id);
    if (t.insured) assert.match(t.insured.currency, /^[A-Z]{3}$/, t.id);
  }
  assert.equal(templateOf('nope').id, 'generic');
  assert.equal(BUILT_IN.length, 20);
  assert.deepEqual(templateOf('gb-fixed-rate-bond').rule, { id: 'gb-fixed-rate-bond', version: 2 });
  assert.deepEqual(BUILT_IN.filter(isGeneric).map((t) => t.id), ['generic', 'generic-compound']);
});

test('months held: whole months, month ends respected', () => {
  assert.equal(monthsHeld('2026-01-31', '2026-02-28'), 1);
  assert.equal(monthsHeld('2026-01-15', '2026-07-14'), 5);
  assert.equal(monthsHeld('2026-01-15', '2026-07-15'), 6);
});

test('Japan: under 6 months the ordinary rate, then a share of the contract rate by months held, tax withheld', () => {
  const r = rulesOf('jp-super-teiki');
  const t = term();
  // 3 months at the 0.2% floor: 1,000,000 × 0.2% × 90/365 = 493, less 20.315% tax.
  assert.equal(figures(t, '2026-04-01', r).ifBrokenToday, 393);
  // 13 months: 60% of 1% for 396 days = 6,510, less tax.
  assert.equal(figures(t, '2027-02-01', r).ifBrokenToday, 5_187);
});

test('Australia: the rate is cut by the share of the term that has run', () => {
  const r = rulesOf('au-term-deposit');
  const t = term({ months: 12, rate: 5 });
  // 73 of 365 days is 20%: 20% of the rate for 73 days.
  assert.equal(figures(t, '2026-03-15', r).ifBrokenToday, Math.round(1_000_000 * 0.05 * 0.2 * 73 / 365));
  // A week in: 10% of the rate.
  assert.equal(figures(t, '2026-01-08', r).ifBrokenToday, Math.round(1_000_000 * 0.05 * 0.1 * 7 / 365));
});

test('Korea: a fixed small rate in the first tenth of the term, then a share of the rate', () => {
  const r = rulesOf('kr-time-deposit');
  const t = term({ months: 12, rate: 3 });
  assert.equal(figures(t, '2026-01-20', r).ifBrokenToday, Math.round(1_000_000 * 0.001 * 19 / 365 * 0.846));
  assert.equal(figures(t, '2026-07-01', r).ifBrokenToday, Math.round(1_000_000 * 0.03 * 0.3 * 181 / 365 * 0.846), '181 days is 49.6% of the term: the 30% step');
});

test('India: the contract rate less 0.5 points for the time held, quarterly compounding at maturity', () => {
  const r = rulesOf('in-fd-cumulative');
  const t = term({ months: 12, rate: 7 });
  assert.equal(figures(t, '2026-07-01', r).ifBrokenToday, Math.round(1_000_000 * 0.065 * 181 / 365 * 0.9));
  assert.equal(figures(t, '2027-01-01', r).atMaturity, 71_859, '7% compounded quarterly');
});

test('US CD: the penalty depends on the term (3 months’ interest up to a year, 6 up to 3 years, 12 beyond)', () => {
  const r = rulesOf('us-cd');
  const at = (months: number) => figures(term({ months, rate: 5, amount: 10_000 }), '2026-07-01', r);
  const earned = (months: number) => at(months).earned;
  assert.equal(at(12).ifBrokenToday, earned(12) - 125);
  assert.equal(at(24).ifBrokenToday, earned(24) - 250);
  assert.equal(at(60).ifBrokenToday, earned(60) - 500);
});

test('your list: your own first, generic always, empty means all', () => {
  const ids = (xs: { id: string }[]) => xs.map((t) => t.id);
  assert.deepEqual(ids(available({ templates: ['vn-maturity', 'vn-monthly'] })), ['generic', 'generic-compound', 'vn-maturity', 'vn-monthly']);
  assert.deepEqual(ids(available({ templates: ['us-cd', 'de-festgeld'] })), ['generic', 'generic-compound', 'us-cd', 'de-festgeld'], 'in the library’s order');
  assert.equal(available({ templates: [] }).length, BUILT_IN.length);
  const own = { ...BUILT_IN[1], id: 'mine', builtIn: false };
  assert.equal(available({ templates: ['jp-super-teiki'] }, [own])[0].id, 'mine');
});

test('library: add and remove single built-ins; generic is always there; removing never empties into "all"', async () => {
  const { addTemplate, isAdded, removeTemplate } = await import('./templates.ts');
  const jp = templateOf('jp-super-teiki');
  let sel = { templates: ['vn-maturity', 'vn-monthly'] };
  assert.equal(isAdded(sel, jp), false);
  sel = addTemplate(sel, jp.id);
  assert.equal(isAdded(sel, jp), true);
  assert.equal(isAdded(sel, templateOf('generic-compound')), true, 'generic: always');
  const noVnMonthly = removeTemplate(sel, 'vn-monthly');
  assert.deepEqual(noVnMonthly, { templates: ['vn-maturity', 'jp-super-teiki'] });
  assert.equal(isAdded(noVnMonthly, templateOf('vn-maturity')), true);
  const all = removeTemplate({ templates: [] }, 'us-cd');
  assert.equal(isAdded(all, templateOf('us-cd')), false);
  assert.equal(isAdded(all, templateOf('de-festgeld')), true);
  assert.deepEqual(removeTemplate({ templates: ['us-cd'] }, 'us-cd'), { templates: ['generic'] });
  assert.deepEqual(removeTemplate({ templates: ['us-cd'] }, 'generic'), { templates: ['us-cd'] }, 'generic cannot be taken out');
});

test('demand and tiered with no steps are the same rules (no new template version for a change of spelling)', () => {
  const vn = templateOf('vn-maturity').rules;
  assert.ok(sameRules({ ...vn, early: { kind: 'demand', rate: 0.1 } }, { ...vn, early: { kind: 'tiered', by: 'share', floorRate: 0.1, steps: [] } }));
  assert.ok(sameRules({ ...vn, early: { kind: 'none' } }, { ...vn, early: { kind: 'tiered', by: 'months', floorRate: 0, steps: [] } }));
  assert.ok(!sameRules({ ...vn, early: { kind: 'demand', rate: 0.1 } }, { ...vn, early: { kind: 'none' } }));
});
