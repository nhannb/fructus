// The impact preview (impact.ts): interest as it is and after a top-up or a withdrawal, and per deposit in a plan.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planWithdrawal } from '@fructus/engine';
import { figures, rulesOf, toDeposit, withChild, type Term } from './engine.ts';
import { impactOfChange, impactOfWithdrawal, planImpacts, sampleDays } from './impact.ts';
import { templateOf } from './templates.ts';

const GENERIC = templateOf('generic').rules;
const t: Term = { id: 't', accountId: 'a', amount: 20_000, rate: 5, start: '2027-01-01', months: 12, templateId: 'generic' };

test('sample days: start, every month to maturity, the action day; fewer for a long term', () => {
  const days = sampleDays('2027-01-01', 12, '2028-01-01', ['2027-04-15', '2029-01-01']);
  assert.equal(days.length, 14, '13 month starts and the action day; a day outside the term is left out');
  assert.equal(days[0], '2027-01-01');
  assert.equal(days.at(-1), '2028-01-01');
  assert.ok(days.includes('2027-04-15'));
  assert.ok(sampleDays('2027-01-01', 600, '2077-01-01').length <= 50, 'a 50-year term is drawn on about 48 days');
});

test('top-up: the same curve until its day, then more interest; the change is the extra interest at maturity', () => {
  const after = withChild(t, { id: 'u', amount: 5_000, start: '2027-04-01' });
  const i = impactOfChange(t, after, GENERIC, '2027-04-01');
  for (const p of i.points.filter((p) => p.date <= '2027-04-01')) assert.equal(p.after, p.before, p.date);
  for (const p of i.points.filter((p) => p.date > '2027-04-01')) assert.ok(p.after > p.before, p.date);
  assert.equal(i.before, figures(t, t.start, GENERIC).atMaturityNet);
  assert.equal(i.after, figures(after, t.start, GENERIC).atMaturityNet);
  assert.equal(i.change, i.after - i.before);
  assert.ok(i.change > 0);
  assert.equal(i.points.at(-1)!.after, i.after, 'the curve ends at the interest at maturity');
});

test('withdrawal: the same curve until its day, a drop on it, and the cost against holding at maturity', () => {
  const { impact, simulation } = impactOfWithdrawal(t, GENERIC, 'USD', '2027-07-01', 5_000);
  for (const p of impact.points.filter((p) => p.date < '2027-07-01')) assert.equal(p.after, p.before, p.date);
  const on = impact.points.find((p) => p.date === '2027-07-01')!;
  assert.ok(on.after < on.before, 'the withdrawn part loses its interest on the day');
  assert.ok(impact.points.some((p) => p.date === '2027-06-30'), 'the day before is drawn, so the drop is straight down');
  assert.equal(impact.change, -simulation.financialImpact.toNumber());
  assert.equal(impact.points.at(-1)!.after, impact.after, 'the curve ends where the change says');
  assert.ok(impact.after < impact.before);
});

test('withdrawing everything: the curve is flat after the day; at maturity, nothing changes', () => {
  const { impact } = impactOfWithdrawal(t, GENERIC, 'USD', '2027-07-01', 20_000);
  const after = impact.points.filter((p) => p.date >= '2027-07-01').map((p) => p.after);
  assert.ok(after.every((x) => x === after[0]), 'nothing more is earned');
  const due = impactOfWithdrawal(t, GENERIC, 'USD', '2028-01-01', 20_000).impact;
  assert.equal(due.change, 0, 'at maturity the whole interest is paid');
});

test('plan: each deposit broken early shows the interest kept, given up, and the charges', () => {
  const sources = [{ deposit: toDeposit(t, 'USD'), rules: rulesOf(t, GENERIC), label: 'Bank A' }];
  const plan = planWithdrawal(sources, [], { need: 8_000, currency: 'USD', today: '2027-07-01', by: '2027-07-01' }).best;
  const [row] = planImpacts(plan.steps, sources);
  assert.equal(row.label, 'Bank A');
  assert.equal(row.before, figures(t, t.start, GENERIC).atMaturityNet);
  assert.equal(row.kept + row.givenUp, row.before);
  assert.ok(row.givenUp > 0);
  assert.equal(planImpacts([], sources).length, 0);
});
