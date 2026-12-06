// Money coming in by month: principal returned at maturity and interest paid after tax, as a chart and a list.
import { AmountDisplay, AnimatedToggleGroup, Card, CardContent, CardHeader, CardTitle } from '@wealthfolio/ui';
import { Bar, BarChart, CartesianGrid, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, XAxis, YAxis, type ChartConfig } from '@wealthfolio/ui/chart';
import { addMonths, type LiquidityItem } from '@fructus/engine';
import { useMemo } from 'react';
import { calendar } from '../lib/calendar.ts';
import { plus, total, type Rules, type Term } from '../lib/engine.ts';
import type { Paid } from '../lib/matching.ts';
import { monthLabel, tickLabel } from './liquidity-format.ts';

const SPANS = [3, 6, 12, 24];

/** The shortest look-ahead that shows every running term's maturity (at most 24 months), for Coming in by month. */
export function fitSpan(items: LiquidityItem[], today: string): number {
  const lastDue = items.at(-1)?.freeOn ?? today;
  return SPANS.find((m) => addMonths(`${today.slice(0, 7)}-01`, m) > lastDue) ?? 24;
}

/**
 * Money coming in each month: principal back at maturity and interest paid (after tax), periodic payouts included.
 * The chart is the kit's stacked bars (as Wealthfolio's Income page); the same figures are listed under it.
 */
export function ComingIn({ terms, today, base, matched, currency, months, onMonths, nameOf }: {
  terms: Term[]; today: string; base: Rules; matched: Map<string, Paid>; currency: string; months: number; onMonths: (m: number) => void;
  nameOf: (t: Term) => string;
}) {
  const cal = useMemo(() => calendar(terms, today, base, matched, months), [terms, today, base, matched, months]);
  const rows = cal.months.filter((m) => m.items.length);
  // Hide the card only when nothing comes in over the longest span; an empty shorter span keeps the toggle to switch back.
  const anyAhead = useMemo(() => rows.length > 0 || calendar(terms, today, base, matched, SPANS.at(-1)!).months.some((m) => m.items.length),
    [rows.length, terms, today, base, matched]);
  if (!anyAhead) return null;
  const data = cal.months.map((m, i) => ({ label: tickLabel(`${m.month}-01`, i === 0 || m.month.endsWith('-01')), principal: m.principal, interest: m.interest }));
  const interest = total(rows.map((m) => m.interest));
  const config = { principal: { label: 'Principal', color: 'var(--chart-1)' }, interest: { label: 'Interest', color: 'var(--chart-2)' } } satisfies ChartConfig;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle className="text-base">Coming in by month</CardTitle>
          <p className="text-muted-foreground text-sm">
            Principal back at maturity and interest after tax, next {months} months · <AmountDisplay value={interest} currency={currency} /> interest
          </p>
        </div>
        <AnimatedToggleGroup variant="secondary" size="xs" items={SPANS.map((m) => ({ value: String(m), label: `${m}m` }))}
          value={String(months)} onValueChange={(v: string) => onMonths(Number(v))} />
      </CardHeader>
      <CardContent className="space-y-4 px-2 pt-0 md:px-6">
        {!rows.length ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm md:px-0">Nothing comes in over the next {months} months.</p>
        ) : <>
        <ChartContainer config={config} className="h-56 w-full">
          <BarChart data={data} margin={{ left: 0, right: 8, top: 12, bottom: 4 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
            <YAxis tickLine={false} axisLine={false} width={56} fontSize={12}
              tickFormatter={(v: number) => new Intl.NumberFormat(undefined, { notation: 'compact' }).format(v)} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="principal" stackId="m" fill="var(--color-principal)" />
            <Bar dataKey="interest" stackId="m" fill="var(--color-interest)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
        <ul className="divide-y px-2 md:px-0">
          {rows.map((m) => (
            <li key={m.month} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
              <span className="min-w-0 basis-40 grow text-sm">
                {monthLabel(`${m.month}-01`, true)}
                <span className="text-muted-foreground block truncate text-xs">
                  {m.items.map((i) => `${nameOf(i.term)}${i.kind === 'payout' ? ' (interest)' : ''}`).join(', ')}
                </span>
              </span>
              <span className="ms-auto flex flex-col items-end tabular-nums">
                <AmountDisplay value={plus(m.principal, m.interest)} currency={currency} className="text-sm font-medium" />
                <span className="text-muted-foreground text-xs">
                  {m.principal > 0 && <><AmountDisplay value={m.principal} currency={currency} /> + </>}
                  <AmountDisplay value={m.interest} currency={currency} /> interest
                </span>
              </span>
            </li>
          ))}
        </ul>
        </>}
      </CardContent>
    </Card>
  );
}
