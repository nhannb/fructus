// Child terms (top-ups) in the add-on (engine.ts, renewal.ts, matching.ts, archive.ts, settings.ts). Figures are worked out by hand:
// Vietnam's rule is simple interest, Actual/365, paid at maturity, in whole dong.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { periodsOf } from './archive.ts';
import { childTerm, figures, parseChild, principalOf, schedule, childrenOutside, withoutChild, withChild, type Term } from './engine.ts';
import { endedPeriods } from './matching.ts';
import { renew } from './renewal.ts';
import { load } from './settings.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };
// 20,000,000 added on 2026-12-01, 182 days before maturity on 2027-06-01.
const topped = withChild(t, { id: 'u1', amount: 20_000_000, start: '2026-12-01' });

test('top-ups: the principal and the interest include them', () => {
  // 100,000,000 × 5.5% × 365/365 = 5,500,000; 20,000,000 × 5.5% × 182/365 = 548,493.15; 6,048,493.15 → 6,048,493.
  assert.equal(principalOf(topped), 120_000_000);
  assert.equal(figures(topped, '2027-06-01', VN).atMaturity, 6_048_493);
  assert.equal(figures(t, '2027-06-01', VN).atMaturity, 5_500_000);
  assert.deepEqual(schedule(topped, VN).map((p) => [p.date, p.net]), [['2027-06-01', 6_048_493]]);
});

test('top-ups: added in date order, removed by id; the last one removed leaves no empty list', () => {
  const two = withChild(topped, { id: 'u0', amount: 1, start: '2026-07-01' });
  assert.deepEqual(two.children!.map((u) => u.id), ['u0', 'u1']);
  assert.deepEqual(withoutChild(two, 'u0').children!.map((u) => u.id), ['u1']);
  assert.equal('children' in withoutChild(topped, 'u1'), false);
});

test('top-ups: the form refuses an amount of 0, a day outside the term, and a bad rate; blank rate is the term\'s', () => {
  assert.deepEqual(parseChild(t, { amount: '5,000', start: '2026-07-01', rate: '' }, 'x').child, { id: 'x', amount: 5_000, start: '2026-07-01' });
  assert.equal(parseChild(t, { amount: '5000', start: '2026-07-01', rate: '6,1' }, 'x').child!.rate, 6.1);
  assert.deepEqual(parseChild(t, { amount: '0', start: '2026-06-01', rate: '200' }, 'x').errors, [
    'Amount: a number above 0.',
    'Date: after the term\'s start (2026-06-01) and before its maturity (2027-06-01).',
    'Rate: a yearly % from 0 to 100, or blank for the term\'s.'
  ]);
  assert.deepEqual(parseChild(t, { amount: '1', start: '' }, 'x').errors, ['Date: a date.']);
});

test('top-ups: a term whose dates change must still contain them', () => {
  assert.deepEqual(childrenOutside(topped), []);
  assert.deepEqual(childrenOutside({ ...topped, months: 6 }).map((u) => u.id), ['u1'], 'matures on 2026-12-01: the top-up is not before it');
});

test('top-ups: renewal starts the next period from the whole principal and keeps them in the history', () => {
  const next = renew(topped, 'all', VN);
  assert.equal(next.amount, 126_048_493, '120,000,000 and the expected 6,048,493');
  assert.equal(next.children, undefined, 'the new period has none yet');
  assert.deepEqual(next.history![0].children, topped.children);
  assert.equal(next.history![0].amount, 100_000_000, 'the period\'s original amount; its top-ups are apart');
  assert.equal(renew(topped, 'principal', VN).amount, 120_000_000);
  // The ended period, rebuilt for matching, owes the same payment as before.
  assert.deepEqual(schedule(endedPeriods(next)[0], VN).map((p) => p.net), [6_048_493]);
  // The Archive shows each period's whole principal.
  assert.deepEqual(periodsOf({ ...next, closedAt: '2028-06-01' }, VN).map((p) => p.amount), [120_000_000, 126_048_493]);
});

test('top-ups: kept on load, in date order; junk dropped', () => {
  const stored = { ...t, templateId: 'vn-maturity', children: [
    { id: 'b', amount: 2, start: '2026-09-01' }, { id: 'a', amount: 1, start: '2026-08-01', rate: 6 },
    { id: 'bad', amount: -1, start: '2026-08-01' }, { id: 'bad2', amount: 1, start: 'soon' }, null
  ] };
  const l = load(JSON.stringify({ version: 2 }), JSON.stringify([stored]));
  assert.deepEqual(l.terms[0].children, [{ id: 'a', amount: 1, start: '2026-08-01', rate: 6 }, { id: 'b', amount: 2, start: '2026-09-01' }]);
  assert.equal('children' in load(JSON.stringify({ version: 2 }), JSON.stringify([{ ...t, templateId: 'vn-maturity' }])).terms[0], false);
});

test("child term: stored with what makes it a child; everything else is its parent's, built when needed", () => {
  const parent: Term = { ...t, templateId: 'vn-maturity', fields: { bank: 'Bank A', note: 'savings' } };
  const c = childTerm(parent, { id: 'u1', amount: 20_000_000, start: '2026-12-01', fields: { note: 'bonus' } });
  assert.equal(c.parentId, 't1');
  assert.equal(c.accountId, 'a', 'the account is the parent\'s');
  assert.equal(c.templateId, 'vn-maturity', 'the template is the parent\'s');
  assert.equal(c.rate, 5.5, 'no rate of its own: the parent\'s');
  assert.equal(c.due, '2027-06-01', 'matures with the parent');
  assert.deepEqual(c.fields, { bank: 'Bank A', note: 'bonus' }, 'its own fields over the parent\'s');
  assert.equal(childTerm({ ...parent, rate: 6 }, { id: 'u2', amount: 1, start: '2026-12-01' }).rate, 6, 'a change to the parent shows at once');
  assert.equal(childTerm(parent, { id: 'u3', amount: 1, start: '2026-12-01', rate: 7 }).rate, 7, 'its own rate over the parent\'s');
});

test('child terms that 0.7 test builds stored as topUps are read as children, on the term and its periods', () => {
  const old = { ...t, templateId: 'vn-maturity', topUps: [{ id: 'u1', amount: 20_000_000, start: '2026-12-01' }],
    history: [{ start: '2025-06-01', months: 12, amount: 90_000_000, rate: 5, paid: null, topUps: [{ id: 'h1', amount: 10_000_000, start: '2025-09-01' }] }] };
  const l = load(null, JSON.stringify([old]));
  const [term] = l.terms;
  assert.deepEqual(term.children, [{ id: 'u1', amount: 20_000_000, start: '2026-12-01' }]);
  assert.deepEqual(term.history?.[0].children, [{ id: 'h1', amount: 10_000_000, start: '2025-09-01' }]);
  assert.ok(!('topUps' in term) && !('topUps' in term.history![0]), 'the old name is gone');
  assert.equal(l.upgraded, true, 'saved back under the new name');
  assert.equal(figures(term, '2027-06-01', VN).atMaturity, 6_048_493, 'figures unchanged');
});
