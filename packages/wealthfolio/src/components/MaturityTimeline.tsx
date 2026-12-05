// The maturity timeline: every running term as a bar from its start to its maturity, on one month axis.
import { AmountDisplay, Card, CardContent, CardHeader, CardTitle } from '@wealthfolio/ui';
import { Bar, BarChart, CartesianGrid, ChartContainer, ChartTooltip, ReferenceLine, XAxis, YAxis, type ChartConfig } from '@wealthfolio/ui/chart';
import { addMonths, daysBetween, type LiquidityItem } from '@fructus/engine';
import type { Term } from '../lib/engine.ts';
import { CLASS, monthLabel, tickLabel } from './liquidity-format.ts';

/** Whole months from a to b (both first-of-month days). */
const monthsFrom = (a: string, b: string) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

/**
 * Each running term as a range from its real start to its maturity, on one month axis from the earliest start to the
 * last maturity: overlaps show, the part already run is lighter, and a line marks today. Sorted by start.
 */
export function MaturityTimeline({ items, terms, today, currency, nameOf }: {
  items: LiquidityItem[]; terms: Map<string, Term>; today: string; currency: string; nameOf: (t: Term) => string;
}) {
  if (!items.length) return null;
  const rows = items.map((i) => ({ i, t: terms.get(i.depositId)! }))
    .sort((a, b) => a.t.start.localeCompare(b.t.start) || a.i.freeOn.localeCompare(b.i.freeOn));
  const from = `${rows[0].t.start.slice(0, 7)}-01`;
  const lastDue = rows.reduce((m, r) => (r.i.freeOn > m ? r.i.freeOn : m), today);
  const to = addMonths(`${lastDue.slice(0, 7)}-01`, 1);
  const months = monthsFrom(from, to);
  const width = daysBetween(from, to);
  const at = (d: string) => Math.max(0, Math.min(width, daysBetween(from, d)));
  // At most about seven ticks, so they fit a phone.
  const every = Math.max(1, Math.ceil(months / 6));
  const ticks = Array.from({ length: Math.floor(months / every) + 1 }, (_, i) => addMonths(from, i * every));
  // The year on the first tick and wherever it changes.
  const tickText = new Map(ticks.map((d, i) => [at(d), tickLabel(d, i === 0 || d.slice(0, 4) !== ticks[i - 1].slice(0, 4))]));
  const data = rows.map(({ i, t }) => {
    const start = at(t.start);
    const now = Math.max(start, at(today));
    return {
      name: nameOf(t), offset: start, run: now - start, left: Math.max(0, at(i.freeOn) - now),
      start: t.start, due: i.freeOn, amount: i.principal.toNumber(), class: CLASS[i.class].label
    };
  });
  const config = { run: { label: 'Run so far', color: 'var(--chart-1)' }, left: { label: 'Remaining', color: 'var(--chart-1)' } } satisfies ChartConfig;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Deposit maturity timeline</CardTitle>
        <p className="text-muted-foreground text-sm">{monthLabel(from, true)} – {monthLabel(addMonths(to, -1), true)} · {items.length} running</p>
      </CardHeader>
      <CardContent className="px-2 pt-0 md:px-6">
        {/* Height follows the number of terms: one row each. */}
        <ChartContainer config={config} className="w-full" style={{ height: 48 + data.length * 36 }}>
          <BarChart data={data} layout="vertical" margin={{ left: 0, right: 12, top: 16, bottom: 0 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.3} />
            <XAxis type="number" domain={[0, width]} ticks={ticks.map(at)} tickLine={false} axisLine={false} fontSize={12}
              interval={0} tickFormatter={(d: number) => tickText.get(d) ?? ''} />
            <YAxis type="category" dataKey="name" width={96} tickLine={false} axisLine={false} fontSize={12} />
            <ChartTooltip cursor={false} content={<TimelineTip currency={currency} />} />
            <Bar dataKey="offset" stackId="t" fill="transparent" isAnimationActive={false} />
            <Bar dataKey="run" stackId="t" fill="var(--color-run)" fillOpacity={0.35} radius={[4, 0, 0, 4]} isAnimationActive={false} />
            <Bar dataKey="left" stackId="t" fill="var(--color-left)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
            <ReferenceLine x={at(today)} stroke="var(--muted-foreground)" strokeDasharray="4 3" label={{ value: 'Today', position: 'top', fontSize: 11 }} />
          </BarChart>
        </ChartContainer>
        <p className="text-muted-foreground mt-2 px-2 text-xs">Each bar runs from a term’s start to its maturity; the lighter part has run.</p>
      </CardContent>
    </Card>
  );
}

function TimelineTip({ active, payload, currency }: { active?: boolean; payload?: { payload: Record<string, string | number> }[]; currency: string }) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="bg-background rounded-md border px-3 py-2 text-xs shadow-md">
      <div className="font-medium">{p.name}</div>
      <div className="text-muted-foreground">{p.start} → {p.due} · {String(p.class).toLowerCase()}</div>
      <AmountDisplay value={Number(p.amount)} currency={currency} />
    </div>
  );
}
