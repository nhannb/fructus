// Received interest matched to expected payments, and term status (matching.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { schedule, type Term } from './engine.ts';
import { endedPeriods, matchPayments, matchTerms, missedPayouts, status } from './matching.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };

const paid = [
  { id: 'p1', accountId: 'a', date: '2027-06-01', amount: 5_500_000 },
  { id: 'p2', accountId: 'a', date: '2027-06-02', amount: 5_400_000 },
  { id: 'p3', accountId: 'b', date: '2027-06-01', amount: 5_500_000 },
  { id: 'far', accountId: 'a', date: '2027-08-01', amount: 5_500_000 }
];

test('matching: each payment takes the INTEREST on its account near its date, closest in amount, once', () => {
  const twins = [t, { ...t, id: 't2' }];
  const pays = twins.flatMap((x) => schedule(x, VN));
  const m = matchPayments(pays, paid, '2027-06-05');
  assert.equal(m.get('t1|2027-06-01')!.id, 'p1');
  assert.equal(m.get('t2|2027-06-01')!.id, 'p2');
  assert.equal(matchPayments(schedule(t, VN), paid, '2027-05-01').size, 0, 'nothing due yet');
  assert.equal(matchPayments(schedule(t, VN), [paid[3]], '2027-09-01').size, 0, 'two months late is not this payment');
  const jp = { ...VN, taxPct: 20 };
  assert.equal(matchPayments(schedule(t, jp), [{ ...paid[0], id: 'n', amount: 4_400_000 }], '2027-06-05').size, 1, 'net of tax matches too');
});

test('status: upcoming, running, paid, waiting, late; missed periodic payouts are listed', () => {
  const none = new Map();
  assert.equal(status(t, '2026-05-01', VN, none), 'upcoming');
  assert.equal(status(t, '2026-12-05', VN, none), 'running');
  assert.equal(status(t, '2027-06-03', VN, matchPayments(schedule(t, VN), paid, '2027-06-03')), 'paid');
  assert.equal(status(t, '2027-06-08', VN, none), 'waiting');
  assert.equal(status(t, '2027-06-09', VN, none), 'late');
  const q = { ...VN, payout: 'quarterly' as const };
  assert.deepEqual(missedPayouts(t, '2026-12-20', q, none).map((p) => p.date), ['2026-09-01', '2026-12-01']);
});

test("a closed term keeps its interest: another term on the account never takes the bank's payment for it", () => {
  const closed: Term = { ...t, id: 'old', closedAt: '2027-06-05' };
  const next: Term = { ...t, id: 'new', start: '2026-06-08', amount: 99_000_000 };
  const bank = [{ id: 'i1', accountId: 'a', date: '2027-06-02', amount: 5_500_000 }];
  const today = '2027-06-10';
  const withoutClosed = matchTerms([next], VN, bank, [], today);
  assert.equal(withoutClosed.get('new|2027-06-08')?.id, 'i1', 'on its own, the next term would take it');
  const all = matchTerms([closed, next], VN, bank, [], today);
  assert.equal(all.get('old|2027-06-01')?.id, 'i1');
  assert.equal(all.get('new|2027-06-08'), undefined);
});

test("a renewed term keeps the interest of its ended period: another term on the account never takes it", () => {
  // Renewed on 2027-06-01; the bank paid that period's 5,500,000 on 2027-06-02.
  const renewed: Term = { ...t, id: 'r', start: '2027-06-01', amount: 105_500_000,
    history: [{ start: '2026-06-01', months: 12, amount: 100_000_000, rate: 5.5, paid: 5_500_000, rolloverBasis: 'actual', rolledOverInterest: 5_500_000, rules: VN }] };
  const other: Term = { ...t, id: 'o', start: '2026-06-05' };
  const bank = [{ id: 'i1', accountId: 'a', date: '2027-06-02', amount: 5_500_000 }];
  const today = '2027-06-10';
  assert.equal(matchTerms([{ ...renewed, history: [] }, other], VN, bank, [], today).get('o|2027-06-05')?.id, 'i1',
    'without the ended period, the other term would take it');
  const m = matchTerms([renewed, other], VN, bank, [], today);
  assert.equal(m.get('r~0|2027-06-01')?.id, 'i1');
  assert.equal(m.get('o|2027-06-05'), undefined);
  assert.ok([...m.keys()].every((k) => !k.startsWith('r|2027-06-01')), 'the current period is not paid by it');
  // History written before 0.6 has no rules: the term's own are used.
  assert.deepEqual(endedPeriods({ ...renewed, rules: VN, history: [{ start: '2026-06-01', months: 12, amount: 1, rate: 5, paid: null }] })[0].rules, VN);
});
