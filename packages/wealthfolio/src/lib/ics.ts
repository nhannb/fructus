// Calendar export (iCalendar, RFC 5545): every coming maturity and interest payment of the active terms, as all-day
// events with a reminder before each, to import into a calendar application. Wealthfolio gives add-ons no
// notifications; a calendar the user already uses can remind them instead.
//
// Each event's UID is stable (term id and date), so importing a newer file updates the events instead of adding
// copies in calendar applications that honour UIDs.
import { addDays } from '@fructus/engine';
import { principalOf, schedule, type Rules, type Term } from './engine.ts';
import type { FieldDef } from './settings.ts';

/** Days before the event that its reminder fires. */
export const REMIND_DAYS = { maturity: 7, payout: 1 } as const;

interface Context {
  today: string;
  base: Rules;
  fields: FieldDef[];
  /** The field that names the bank, if any: it names each event. */
  bankField?: string;
  accountOf: (id: string) => { name: string; currency: string } | undefined;
  templateName: (t: Term) => string;
}

/** Text escaped for a TEXT value: backslash, semicolon, comma, and new lines. */
export const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** A content line folded at 75 octets, continuation lines starting with a space (RFC 5545, 3.1). */
export function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let part = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(part);
      part = '';
      size = 0;
    }
    part += ch;
    size += n;
  }
  out.push(part);
  return out.join('\r\n ');
}

const day = (d: string) => d.replace(/-/g, '');
const money = (x: number, currency: string) => `${x.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`;

/** The calendar file for `terms` (resolved, active). Payments before `today` are left out. */
export function maturityCalendar(terms: Term[], c: Context): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fructus//Cash & Deposits//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Term deposits'];
  const stamp = `${day(c.today)}T000000Z`;
  const events = terms.flatMap((t) => schedule(t, c.base).filter((p) => p.date >= c.today).map((p) => ({ t, p })))
    .sort((a, b) => (a.p.date < b.p.date ? -1 : a.p.date > b.p.date ? 1 : a.t.id < b.t.id ? -1 : 1));
  for (const { t, p } of events) {
    const account = c.accountOf(t.accountId);
    const ccy = account?.currency ?? '';
    const bank = (c.bankField && t.fields?.[c.bankField]) || c.fields.map((f) => t.fields?.[f.id]).find(Boolean) || c.templateName(t);
    const principal = principalOf(t);
    const summary = p.final
      ? `${bank} deposit matures: ${money(principal, ccy)} + ${money(p.net, ccy)} interest`
      : `${bank} deposit pays interest: ${money(p.net, ccy)}`;
    const description = [
      `${c.templateName(t)} on ${account?.name ?? t.accountId}.`,
      `Principal ${money(principal, ccy)} at ${t.rate}%, from ${t.start} for ${t.months} months.`,
      `Interest ${money(p.net, ccy)} after tax (expected, not yet received).`,
      p.final ? 'Renew or close it under Deposits in Wealthfolio.' : 'Check the bank paid it under Deposits in Wealthfolio.'
    ].join('\n');
    const remind = p.final ? REMIND_DAYS.maturity : REMIND_DAYS.payout;
    lines.push('BEGIN:VEVENT', `UID:${t.id}-${day(p.date)}@fructus`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(p.date)}`, `DTEND;VALUE=DATE:${day(addDays(p.date, 1))}`,
      `SUMMARY:${icsText(summary)}`, `DESCRIPTION:${icsText(description)}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:-P${remind}D`, `DESCRIPTION:${icsText(summary)}`, 'END:VALARM',
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
