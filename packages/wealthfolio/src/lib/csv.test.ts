// CSV export (csv.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, paymentsCsv, termsCsv, toCsv } from './csv.ts';
import type { Term } from './engine.ts';
import { DEFAULT_FIELDS } from './settings.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const a: Term = { id: 'a', accountId: 'acc', amount: 10_000_000, rate: 6, start: '2026-03-10', months: 12, fields: { bank: 'Bank A' } };
const q: Term = { id: 'q', accountId: 'acc', amount: 20_000_000, rate: 7, start: '2026-11-15', months: 6, rules: { ...VN, payout: 'quarterly' }, fields: { bank: 'Bank B, Ltd' } };

test('csv: quotes where needed, formulas defused, numbers plain, a byte-order mark for Excel', () => {
  assert.equal(cell('Bank B, Ltd'), '"Bank B, Ltd"');
  assert.equal(cell('say "hi"'), '"say ""hi"""');
  assert.equal(cell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(cell(-5), '-5');
  assert.equal(cell(undefined), '');
  assert.equal(toCsv([['a', 1]]), '\uFEFFa,1\r\n');
});

test('csv: terms and payments with the user’s fields as columns', () => {
  const ctx = {
    today: '2026-12-05', base: VN, matched: new Map(), lateAfterDays: 7, fields: DEFAULT_FIELDS,
    accountOf: () => ({ name: 'Savings', currency: 'VND' }), templateName: () => 'Term deposit, interest at maturity'
  };
  const terms = termsCsv([a, q], ctx).replace('\uFEFF', '').split('\r\n');
  assert.match(terms[0], /^Account,Currency,Bank,Note,Amount,Of which top-ups,Withdrawn,Rate %,APY %,Template,/);
  assert.match(terms[1], /^Savings,VND,Bank A,,10000000,0,0,6,6,"Term deposit, interest at maturity",simple,act365,maturity,0,2026-03-10,12,2027-03-10,/);
  assert.match(terms[2], /"Bank B, Ltd"/);
  const pays = paymentsCsv([a, q], ctx).replace('\uFEFF', '').trim().split('\r\n');
  assert.equal(pays.length, 1 + 1 + 2);
  assert.match(pays[1], /^2027-02-15,Savings,VND,"Bank B, Ltd",,payout,0,/);
  assert.match(pays.at(-1)!, /^2027-05-15,.*,maturity,20000000,/);
  // A top-up: Amount is the whole principal, with the top-ups apart; the maturity returns all of it.
  const topped = { ...a, children: [{ id: 'u1', amount: 2_000_000, start: '2026-09-10' }] };
  assert.match(termsCsv([topped], ctx).replace('\uFEFF', '').split('\r\n')[1], /^Savings,VND,Bank A,,12000000,2000000,0,6,/);
  assert.match(paymentsCsv([topped], ctx).replace('\uFEFF', '').trim().split('\r\n').at(-1)!, /,maturity,12000000,/);
  // A withdrawal: Amount is what stays in, the withdrawals apart; the maturity returns what stays in.
  const taken = { ...topped, withdrawals: [{ id: 'w1', amount: 3_000_000, date: '2026-10-10' }] };
  assert.match(termsCsv([taken], ctx).replace('\uFEFF', '').split('\r\n')[1], /^Savings,VND,Bank A,,9000000,2000000,3000000,6,/);
  assert.match(paymentsCsv([taken], ctx).replace('\uFEFF', '').trim().split('\r\n').at(-1)!, /,maturity,9000000,/);
});
