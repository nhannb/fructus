// Calendar export (ics.ts): iCalendar events for coming maturities and payments, with reminders.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withTopUp, type Term } from './engine.ts';
import { fold, icsText, maturityCalendar, REMIND_DAYS } from './ics.ts';
import { DEFAULT_FIELDS } from './settings.ts';
import { templateOf } from './templates.ts';

const VN = templateOf('vn-maturity').rules;
const ctx = {
  today: '2026-12-05', base: VN, fields: DEFAULT_FIELDS, bankField: 'bank',
  accountOf: () => ({ name: 'Savings', currency: 'VND' }), templateName: () => 'Term deposit, interest at maturity'
};
const t: Term = { id: 't1', accountId: 'a', fields: { bank: 'Bank A' }, amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12 };
// Unfold continuation lines, so tests read whole content lines.
const lines = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n');

test('calendar: one all-day event at maturity, with a reminder a week before', () => {
  const ics = maturityCalendar([t], ctx);
  const l = lines(ics);
  assert.equal(l[0], 'BEGIN:VCALENDAR');
  assert.ok(l.includes('VERSION:2.0'));
  assert.equal(l.filter((x) => x === 'BEGIN:VEVENT').length, 1);
  assert.ok(l.includes('UID:t1-20270601@fructus'), 'stable: the same term and day give the same UID');
  assert.ok(l.includes('DTSTART;VALUE=DATE:20270601'));
  assert.ok(l.includes('DTEND;VALUE=DATE:20270602'));
  assert.ok(l.includes('SUMMARY:Bank A deposit matures: 100\\,000\\,000 VND + 5\\,500\\,000 VND interest'));
  assert.ok(l.includes(`TRIGGER:-P${REMIND_DAYS.maturity}D`));
  assert.ok(l.includes('DTSTAMP:20261205T000000Z'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.split('\r\n').every((x) => new TextEncoder().encode(x).length <= 75), 'every line folded to 75 octets');
});

test('calendar: interest payments too, a day\'s reminder; payments already past are left out', () => {
  // Quarterly from 2026-06-01: 09-01 and 12-01 are past on 2026-12-05; 2027-03-01 and the maturity remain.
  const q = { ...t, rules: { ...VN, payout: 'quarterly' as const } };
  const l = lines(maturityCalendar([q], { ...ctx, base: { ...VN, payout: 'quarterly' } }));
  assert.deepEqual(l.filter((x) => x.startsWith('DTSTART')), ['DTSTART;VALUE=DATE:20270301', 'DTSTART;VALUE=DATE:20270601']);
  assert.ok(l.some((x) => x.startsWith('SUMMARY:Bank A deposit pays interest: ')));
  assert.ok(l.includes(`TRIGGER:-P${REMIND_DAYS.payout}D`));
});

test('calendar: the maturity returns the principal with its top-ups', () => {
  // 100,000,000 and 20,000,000 added on 2026-12-01: 5,500,000 + 548,493.15 → 6,048,493 at maturity.
  const l = lines(maturityCalendar([withTopUp(t, { id: 'u', amount: 20_000_000, start: '2026-12-01' })], ctx));
  assert.ok(l.includes('SUMMARY:Bank A deposit matures: 120\\,000\\,000 VND + 6\\,048\\,493 VND interest'));
});

test('calendar: no bank: the first field with a value, else the template names the event', () => {
  const l = lines(maturityCalendar([{ ...t, fields: {} }], ctx));
  assert.ok(l.some((x) => x.startsWith('SUMMARY:Term deposit\\, interest at maturity deposit matures')));
});

test('calendar: text escaped and lines folded by octets, never inside a character', () => {
  assert.equal(icsText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  const long = `SUMMARY:${'Ngân hàng '.repeat(12)}`;
  const folded = fold(long);
  assert.equal(folded.replace(/\r\n /g, ''), long);
  for (const x of folded.split('\r\n')) assert.ok(new TextEncoder().encode(x).length <= 75);
  assert.equal(fold('short'), 'short');
});
