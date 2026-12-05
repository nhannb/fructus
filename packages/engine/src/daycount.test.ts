// Calendar dates (dates.ts) and day-count conventions (daycount.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, addMonths, daysBetween, isDate, yearFraction } from './index.ts';

const n = (x: { toNumber(): number }) => x.toNumber();

test('day counts: actual/365, actual/360, 30/360 (whole months are whole years), exact ratios', () => {
  assert.equal(n(yearFraction('2026-06-01', '2027-06-01', 'act365')), 1);
  assert.equal(n(yearFraction('2027-06-01', '2028-06-01', 'act365')), 366 / 365, 'a leap year has 366 days over 365');
  assert.equal(n(yearFraction('2026-06-01', '2027-06-01', 'act360')), 365 / 360);
  assert.equal(n(yearFraction('2026-01-31', '2027-01-31', '30/360')), 1);
  assert.equal(n(yearFraction('2026-02-28', '2026-03-31', '30/360')), 33 / 360);
  assert.equal(n(yearFraction('2027-01-01', '2026-01-01', 'act365')), 0, 'backwards is no time');
});

test('dates: only real calendar dates; leap days; month ends', () => {
  assert.ok(isDate('2028-02-29'));
  assert.ok(!isDate('2026-02-29'), '2026 is not a leap year');
  assert.ok(!isDate('2100-02-29'), 'century years are leap years only when divisible by 400');
  assert.ok(isDate('2000-02-29'));
  assert.ok(!isDate('2026-13-01'));
  assert.ok(!isDate('2026-1-01'));
  assert.ok(!isDate('2026-01-01T00:00:00Z'), 'a date, not an instant');
  assert.equal(daysBetween('2028-02-28', '2028-03-01'), 2, 'across a leap day');
  assert.equal(daysBetween('2026-03-01', '2026-03-01'), 0);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29', 'the last day of a leap February');
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2026-02-28', 12), '2027-02-28', 'month-end start does not drift to the 31st');
  assert.equal(addMonths('2026-11-15', 3), '2027-02-15', 'across a year end');
});

test('day counts across a leap year and at period boundaries', () => {
  // 2028 is a leap year: 366 actual days. Actual/365 counts them over 365, so a year earns slightly more than 1.
  assert.equal(n(yearFraction('2028-01-01', '2029-01-01', 'act365')), 366 / 365);
  assert.equal(n(yearFraction('2028-01-01', '2029-01-01', 'act360')), 366 / 360);
  assert.equal(n(yearFraction('2028-01-01', '2029-01-01', '30/360')), 1, '30/360 ignores the leap day');
  assert.equal(n(yearFraction('2026-01-01', '2026-01-02', 'act365')), 1 / 365, 'one day');
  assert.equal(n(yearFraction('2026-01-01', '2026-01-01', 'act365')), 0, 'the same day: no time');
  assert.equal(n(yearFraction('2026-01-30', '2026-03-31', '30/360')), 60 / 360, 'start on the 30th: a 31st end counts as the 30th');
  assert.equal(n(yearFraction('2026-01-15', '2026-03-31', '30/360')), 76 / 360, 'start before the 30th: a 31st end stays');
  assert.equal(n(yearFraction('2026-01-31', '2026-02-28', '30/360')), 28 / 360, 'February end is not adjusted (US bond basis)');
});
