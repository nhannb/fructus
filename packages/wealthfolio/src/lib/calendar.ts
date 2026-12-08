// What falls due when: every payment of every term (maturities with their principal, payouts before them), by month,
// for the months ahead; payments already due that no Interest activity matched stay on top until they are.
import { addMonths } from '@fructus/engine';
import { plus, principalOf, schedule, type Rules, type Term } from './engine.ts';
import type { Paid } from './matching.ts';

export interface CalendarItem {
  date: string;
  term: Term;
  kind: 'maturity' | 'payout';
  /** Principal coming back (maturities only). */
  principal: number;
  /** Interest after tax. */
  interest: number;
  /** The bank's Interest activity for it, once matched. */
  paid?: Paid;
}

export interface CalendarMonth {
  /** YYYY-MM */
  month: string;
  principal: number;
  interest: number;
  items: CalendarItem[];
}

/**
 * `terms` with their rules resolved (settings.resolved). The window starts with the current month and runs `months`
 * months. Overdue: due before today, not matched, oldest first.
 */
export function calendar(terms: Term[], today: string, base: Rules, matched: Map<string, Paid>, months: number) {
  const first = `${today.slice(0, 7)}-01`;
  const end = addMonths(first, months);
  const overdue: CalendarItem[] = [];
  const byMonth = new Map<string, CalendarMonth>();
  for (let i = 0; i < months; i++) {
    const m = addMonths(first, i).slice(0, 7);
    byMonth.set(m, { month: m, principal: 0, interest: 0, items: [] });
  }
  for (const t of terms) {
    for (const p of schedule(t, base)) {
      const paid = matched.get(`${t.id}|${p.date}`);
      const item: CalendarItem = { date: p.date, term: t, kind: p.final ? 'maturity' : 'payout', principal: p.final ? principalOf(t) : 0, interest: p.net, paid };
      if (p.date < today && !paid) overdue.push(item);
      else if (p.date >= first && p.date < end) {
        const m = byMonth.get(p.date.slice(0, 7))!;
        m.items.push(item);
        m.principal = plus(m.principal, item.principal);
        m.interest = plus(m.interest, item.interest);
      }
    }
  }
  const byDate = (a: CalendarItem, b: CalendarItem) => a.date.localeCompare(b.date) || a.term.id.localeCompare(b.term.id);
  for (const m of byMonth.values()) m.items.sort(byDate);
  return { overdue: overdue.sort(byDate), months: [...byMonth.values()] };
}
