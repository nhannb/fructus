// The impact preview's chart: interest earned over a term as it is (dashed) and after an action (solid), with today
// and the action's day marked. Used by Top-ups and the early-withdrawal simulation; the planner uses ImpactBars.
import { AmountDisplay } from '@wealthfolio/ui';
import {
  Bar, BarChart, CartesianGrid, ChartContainer, ChartTooltip, ChartTooltipContent, Line, LineChart, ReferenceLine, XAxis, YAxis,
  type ChartConfig
} from '@wealthfolio/ui/chart';
import type { ReactNode } from 'react';
import type { DepositImpact, Impact } from '../lib/impact.ts';
import { tickLabel } from './liquidity-format.ts';

const at = (d: string) => Date.parse(`${d}T00:00:00Z`);
const compact = (v: number) => new Intl.NumberFormat(undefined, { notation: 'compact' }).format(v);
const dayLabel = (d: string) =>
  new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(at(d)));

/** One figure of the preview: a label over an amount, coloured for a gain or a loss. */
export function ImpactFigure({ label, value, currency, tone }: { label: string; value: number; currency: string; tone?: 'gain' | 'loss' }) {
  return (
    <div className="bg-muted/50 rounded-md px-3 py-2">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className={`text-base font-medium tabular-nums ${tone === 'gain' ? 'text-success' : tone === 'loss' ? 'text-destructive' : ''}`}>
        {tone === 'gain' && value > 0 ? '+' : ''}<AmountDisplay value={value} currency={currency} />
      </div>
    </div>
  );
}

/** The preview's figures in a row: two to three. */
export const ImpactFigures = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-3 gap-2">{children}</div>;

export function ImpactChart({ impact, today, tone, afterLabel }: {
  impact: Impact; today: string; tone: 'gain' | 'loss'; afterLabel: string;
}) {
  const config = {
    before: { label: 'As it is', color: 'var(--muted-foreground)' },
    after: { label: afterLabel, color: tone === 'gain' ? 'var(--chart-1)' : 'var(--destructive)' }
  } satisfies ChartConfig;
  const data = impact.points.map((p) => ({ x: at(p.date), date: p.date, before: p.before, after: p.after }));
  const first = impact.points[0]?.date ?? impact.date;
  const ticks = impact.points.filter((p, i) => i === 0 || p.date.slice(5, 10) === '01-01' || p === impact.points.at(-1)).map((p) => at(p.date));
  const showToday = today > first && today < impact.due;
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-1.5"><span className="inline-block w-3" style={{ borderTop: '2px dashed var(--muted-foreground)' }} />As it is</span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3" style={{ background: config.after.color }} />{afterLabel}
        </span>
      </div>
      <ChartContainer config={config} className="h-48 w-full">
        <LineChart data={data} margin={{ left: 0, right: 12, top: 16, bottom: 4 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.3} />
          <XAxis dataKey="x" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={ticks} tickLine={false} axisLine={false}
            tickMargin={8} fontSize={12} tickFormatter={(x: number) => tickLabel(new Date(x).toISOString().slice(0, 10), true)} />
          <YAxis tickLine={false} axisLine={false} width={52} fontSize={12} tickFormatter={compact} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(_: unknown, p: readonly { payload?: { date?: string } }[]) => dayLabel(p?.[0]?.payload?.date ?? first)} />} />
          {showToday && <ReferenceLine x={at(today)} stroke="var(--muted-foreground)" strokeDasharray="4 3" label={{ value: 'Today', position: 'top', fontSize: 11 }} />}
          <ReferenceLine x={at(impact.date)} stroke="var(--color-after)" strokeOpacity={0.5} />
          <Line dataKey="before" type="linear" stroke="var(--color-before)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          <Line dataKey="after" type="linear" stroke="var(--color-after)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
    </div>
  );
}

/** For each deposit a plan breaks: its interest at maturity, as kept, given up, and the charges on top. */
export function ImpactBars({ rows }: { rows: DepositImpact[] }) {
  if (!rows.length) return null;
  const config = {
    kept: { label: 'Interest you keep', color: 'var(--chart-1)' },
    givenUp: { label: 'Interest given up', color: 'var(--destructive)' },
    charges: { label: 'Charges', color: 'var(--warning)' }
  } satisfies ChartConfig;
  const hasCharges = rows.some((r) => r.charges > 0);
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: config.kept.color }} />Interest you keep</span>
        <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: config.givenUp.color }} />Interest given up</span>
        {hasCharges && <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: config.charges.color }} />Charges</span>}
      </div>
      <ChartContainer config={config} className="w-full" style={{ height: 36 * rows.length + 36 }}>
        <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 12, top: 4, bottom: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.3} />
          <XAxis type="number" tickLine={false} axisLine={false} fontSize={12} tickFormatter={compact} />
          <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={96} fontSize={12} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="kept" stackId="i" fill="var(--color-kept)" barSize={18} isAnimationActive={false} />
          <Bar dataKey="givenUp" stackId="i" fill="var(--color-givenUp)" barSize={18} isAnimationActive={false} />
          {hasCharges && <Bar dataKey="charges" stackId="i" fill="var(--color-charges)" barSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false} />}
        </BarChart>
      </ChartContainer>
    </div>
  );
}
