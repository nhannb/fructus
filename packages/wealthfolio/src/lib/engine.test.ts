// The add-on's mapping of stored terms onto @fructus/engine (engine.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMonths, dayOf, isDate } from '@fructus/engine';
import { apy, figures, interestBetween, parseTerm, schedule, total, yearFraction, type Rules, type Term } from './engine.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };

test('dates: a month on keeps the day or takes the month end; real dates only; activity days in local time', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2027-11-30', 3), '2028-02-29');
  assert.equal(addMonths('2026-10-10', 13), '2027-11-10');
  assert.ok(isDate('2028-02-29') && !isDate('2027-02-29') && !isDate('2027-6-1'));
  assert.equal(dayOf('2027-05-31T17:00:00Z', 'Asia/Ho_Chi_Minh'), '2027-06-01');
});

test('day counts: actual/365, actual/360, 30/360 (whole months are whole years)', () => {
  assert.equal(yearFraction('2026-06-01', '2027-06-01', 'act365'), 1);
  assert.equal(yearFraction('2027-06-01', '2028-06-01', 'act365'), 366 / 365);
  assert.equal(yearFraction('2026-06-01', '2027-06-01', 'act360'), 365 / 360);
  assert.equal(yearFraction('2026-01-31', '2027-01-31', '30/360'), 1);
  assert.equal(yearFraction('2026-02-28', '2026-03-31', '30/360'), 33 / 360);
});

test('simple interest, Vietnam: 100M at 5.5% earns 2,817,808 by day 187 and 5,500,000 at maturity', () => {
  const f = figures(t, '2026-12-05', VN);
  assert.equal(f.earned, 2_817_808);
  assert.equal(f.atMaturity, 5_500_000);
  assert.equal(f.daysLeft, 178);
  assert.equal(f.state, 'running');
  assert.equal(f.ifBrokenToday, 51_233, 'the 0.1% demand rate for 187 days');
});

test('compounding: APY, and a US CD compounding daily earns more than the same rate simple', () => {
  assert.equal(apy(5, 'simple'), 5);
  assert.equal(apy(5, 'daily').toFixed(3), '5.127');
  assert.equal(apy(5, 'monthly').toFixed(3), '5.116');
  const us = templateOf('us-cd').rules;
  const cd: Term = { id: 'cd', accountId: 'u', amount: 10_000, rate: 5, start: '2026-01-01', months: 12 };
  assert.equal(figures(cd, '2027-01-01', us).atMaturity, 513);
  assert.equal(Math.round(interestBetween(10_000, 5, '2026-01-01', '2027-01-01', VN)), 500);
});

test('tax withheld: Japan keeps 20.315% back, so the net at maturity is lower', () => {
  const jp = templateOf('jp-super-teiki').rules;
  const f = figures({ id: 'j', accountId: 'j', amount: 1_000_000, rate: 0.5, start: '2026-04-01', months: 12 }, '2027-04-01', jp);
  assert.equal(f.atMaturity, 5_000);
  assert.equal(f.atMaturityNet, 3_984);
});

test('early withdrawal: demand rate, a share of what was earned, none, or a months-of-interest penalty that can cut principal', () => {
  const at = (early: Rules['early'], day: string) => figures(t, day, { ...VN, early }).ifBrokenToday;
  assert.equal(at({ kind: 'fraction', pct: 80 }, '2026-12-05'), 2_254_246);
  assert.equal(at({ kind: 'none' }, '2026-12-05'), 0);
  assert.equal(at({ kind: 'penaltyMonths', months: 3 }, '2026-12-05'), 1_442_808);
  assert.equal(at({ kind: 'penaltyMonths', months: 3 }, '2026-07-01'), -922_945, 'a month in: the penalty is more than was earned');
});

test('periodic payouts: one payment per period, the last one at maturity, none compounded', () => {
  const q = { ...VN, payout: 'quarterly' as const };
  const s = schedule(t, q);
  assert.deepEqual(s.map((p) => p.date), ['2026-09-01', '2026-12-01', '2027-03-01', '2027-06-01']);
  assert.equal(s.reduce((n, p) => n + p.gross, 0), 5_499_999, 'per-period rounding');
  assert.ok(s.at(-1)!.final && !s[0].final);
  assert.equal(figures(t, '2026-12-05', q).earned, 2_817_808, 'two payments made (1,386,301 + 1,371,233) plus four days accrued (60,274)');
  const short = schedule({ ...t, months: 13 }, q);
  assert.equal(short.at(-1)!.date, '2027-07-01', 'a 13-month term ends with a one-month period');
});

test('parseTerm: the form is checked, blank is not 0, fields trimmed and empty ones dropped, rules only when Custom', () => {
  const ok = parseTerm({ accountId: 'a', amount: '100,000,000', rate: '5,5', start: '2026-06-01', months: '12', templateId: 'vn-maturity',
    fields: { bank: ' Bank A ', note: ' ' } }, ['a'], 'n');
  assert.deepEqual(ok.term, { id: 'n', accountId: 'a', amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12, templateId: 'vn-maturity',
    fields: { bank: 'Bank A' }, history: [] });
  assert.equal(parseTerm({ accountId: 'x', amount: '', rate: '', start: '2026-02-30', months: '1.5' }, ['a'], 'n').errors!.length, 6);
  const custom = parseTerm({ accountId: 'a', amount: '1', rate: '1', start: '2026-06-01', months: '1', templateId: 'custom', rules: VN }, ['a'], 'c');
  assert.deepEqual(custom.term!.rules, VN);
  assert.equal(parseTerm({ accountId: 'a', amount: '1', rate: '1', start: '2026-06-01', months: '1', templateId: 'vn-maturity', rules: VN }, ['a'], 'd').term!.rules, undefined);
});

test('total: amounts the UI holds as numbers are summed in decimal', () => {
  assert.notEqual(0.1 + 0.2, 0.3);
  assert.equal(total([0.1, 0.2]), 0.3);
  assert.equal(total([]), 0);
  assert.equal(total(['1000000', 2_817_808]), 3_817_808);
});
