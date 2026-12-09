// CSV for spreadsheets: UTF-8 with a byte-order mark (Excel then reads accents and CJK right), ISO dates, plain numbers
// (no grouping, no currency sign), one header row. A text cell that a spreadsheet would run as a formula is prefixed
// with a quote.
import { figures, principalOf, schedule, total, type Rules, type Term } from './engine.ts';
import { status, type Paid, type Status } from './matching.ts';
import type { FieldDef } from './settings.ts';

export function cell(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export const toCsv = (rows: unknown[][]) => `﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

interface Context {
  today: string;
  base: Rules;
  matched: Map<string, Paid>;
  lateAfterDays: number;
  fields: FieldDef[];
  accountOf: (id: string) => { name: string; currency: string } | undefined;
  templateName: (t: Term) => string;
}

const STATUS: Record<Status, string> = { upcoming: 'not started', running: 'running', paid: 'paid', waiting: 'due, waiting', late: 'due, late' };

/** One row per term: account, fields, amount, rate and rules, dates, figures, status. `terms` resolved. */
export function termsCsv(terms: Term[], c: Context): string {
  const head = ['Account', 'Currency', ...c.fields.map((f) => f.label), 'Amount', 'Of which top-ups', 'Withdrawn', 'Rate %', 'APY %', 'Template', 'Compounding',
    'Day count', 'Interest paid', 'Tax %', 'Start', 'Months', 'Due', 'Days left', 'Earned so far (gross)', 'Earned so far (net)',
    'At maturity (gross)', 'At maturity (net)', 'If broken today (net)', 'Status', 'Renewed'];
  const rows = terms.map((t) => {
    const a = c.accountOf(t.accountId);
    const f = figures(t, c.today, c.base);
    const r = { ...c.base, ...t.rules };
    return [a?.name ?? t.accountId, a?.currency ?? '', ...c.fields.map((x) => t.fields?.[x.id] ?? ''), principalOf(t), total((t.children ?? []).map((u) => u.amount)),
      total((t.withdrawals ?? []).map((w) => w.amount)), t.rate,
      Math.round(f.apy * 1000) / 1000, c.templateName(t), r.compounding, r.dayCount, r.payout, r.taxPct, t.start, t.months, f.due,
      f.daysLeft, f.earned, f.earnedNet, f.atMaturity, f.atMaturityNet, f.ifBrokenToday,
      STATUS[status(t, c.today, c.base, c.matched, c.lateAfterDays)], t.history?.length ?? 0];
  });
  return toCsv([head, ...rows]);
}

/** One row per payment of every term: date, kind, gross, tax, net, and the Interest activity matched to it. */
export function paymentsCsv(terms: Term[], c: Context): string {
  const head = ['Date', 'Account', 'Currency', ...c.fields.map((f) => f.label), 'Kind', 'Principal', 'Interest (gross)', 'Tax',
    'Interest (net)', 'Matched', 'Matched date', 'Matched amount'];
  const rows = terms
    .flatMap((t) => schedule(t, c.base).map((p) => ({ t, p })))
    .sort((x, y) => x.p.date.localeCompare(y.p.date))
    .map(({ t, p }) => {
      const a = c.accountOf(t.accountId);
      const m = c.matched.get(`${t.id}|${p.date}`);
      return [p.date, a?.name ?? t.accountId, a?.currency ?? '', ...c.fields.map((x) => t.fields?.[x.id] ?? ''),
        p.final ? 'maturity' : 'payout', p.final ? principalOf(t) : 0, p.gross, p.gross - p.net, p.net, m ? 'yes' : p.date <= c.today ? 'no' : '',
        m?.date ?? '', m?.amount ?? ''];
    });
  return toCsv([head, ...rows]);
}
