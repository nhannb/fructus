// When your money comes free: a short summary by class (available, restricted, locked, from each term's own
// withdrawal terms), principal by when it becomes available, a timeline of every running term, and timing notes.
// Per currency; every figure is also written out, so nothing depends on reading a bar. The figures are
// @fructus/engine's.
import {
  AmountDisplay, AnimatedToggleGroup, Card, CardContent, CardHeader, CardTitle, Progress, Sheet, SheetContent, SheetDescription, SheetHeader,
  SheetTitle
} from '@wealthfolio/ui';
import { cashItem, classify, interestSummary, ladder, notes, overview, type LiquidityItem, type PlanCash } from '@fructus/engine';
import { useMemo, useState } from 'react';
import { plus, principalOf, rulesOf, toDeposit, type Rules, type Term } from '../lib/engine.ts';
import { coverage, plannerCashAvailable, plannerEligibleTerms } from '../lib/coverage.ts';
import type { Paid } from '../lib/matching.ts';
import type { FieldDef } from '../lib/settings.ts';
import type { Account } from '../hooks/useDeposits.ts';
import { ComingIn, fitSpan } from './ComingIn.tsx';
import { InflationNote } from './InflationNote.tsx';
import { CLASS, pct } from './liquidity-format.ts';
import { MaturityTimeline } from './MaturityTimeline.tsx';
import { Planner, type CashReserveInfo } from './Planner.tsx';

interface Props {
  terms: Term[];
  accounts: Map<string, Account>;
  balances: Map<string, number>;
  today: string;
  base: Rules;
  matched: Map<string, Paid>;
  fields: FieldDef[];
  templateName: (t: Term) => string;
  /** Inflation you assume, % a year, by currency (settings). */
  inflation?: Record<string, number>;
  /** Cash held aside from planner use, by Wealthfolio account. */
  cashReserves?: Record<string, number>;
  /** Opens Settings where the inflation is set. */
  onSetInflation: () => void;
  /** Whether the Need money? panel is open (the header's button opens it too). */
  planning: boolean;
  onPlanning: (open: boolean) => void;
}

export function LiquidityView({ terms, accounts, balances, today, base, matched, fields, templateName, inflation, cashReserves, onSetInflation, planning, onPlanning }: Props) {
  const first = fields.find((f) => f.column);
  const nameOf = (t: Term) => (first && t.fields?.[first.id]) || templateName(t);

  const { items, byId, cash, reserves, summary, received, accountCoverage, eligible } = useMemo(() => {
    const byId = new Map<string, Term>();
    const items: LiquidityItem[] = [];
    const inTerms = new Map<string, number>();
    const forSummary = [];
    for (const t of terms) {
      const ccy = accounts.get(t.accountId)?.currency;
      if (!ccy) continue;
      byId.set(t.id, t);
      items.push(classify(toDeposit(t, ccy), rulesOf(t, base), today));
      forSummary.push({ deposit: toDeposit(t, ccy), rules: rulesOf(t, base) });
      inTerms.set(t.accountId, plus(inTerms.get(t.accountId) ?? 0, principalOf(t)));
    }
    // The account balance includes the terms on it; what is left over is cash, available now.
    const cash: PlanCash[] = [];
    const reserves: CashReserveInfo[] = [];
    for (const [id, a] of accounts) {
      const left = plus(balances.get(id) ?? 0, -(inTerms.get(id) ?? 0));
      if (left > 0) {
        items.push(cashItem({ id: `cash:${id}`, currency: a.currency, amount: String(left), reason: `Cash on ${a.name}, outside terms` }, today));
      }
      const reserved = cashReserves?.[id] ?? 0;
      const held = Math.min(Math.max(left, 0), reserved);
      if (reserved > 0) reserves.push({ id, label: a.name, currency: a.currency, amount: reserved, held, shortfall: plus(reserved, -held) });
      const available = plannerCashAvailable(balances.get(id) ?? 0, inTerms.get(id) ?? 0, reserved);
      if (available > 0) cash.push({ id: `cash:${id}`, currency: a.currency, amount: String(available), label: `Cash on ${a.name}` });
    }
    const received = new Map<string, number>();
    for (const [key, p] of matched) {
      const t = byId.get(key.split('|')[0]);
      const ccy = t && accounts.get(t.accountId)?.currency;
      if (ccy) received.set(ccy, plus(received.get(ccy) ?? 0, p.amount));
    }
    return { items, byId, cash, reserves, summary: interestSummary(forSummary, today), received,
      accountCoverage: coverage(terms, balances), eligible: plannerEligibleTerms(terms, balances) };
  }, [terms, accounts, balances, today, base, matched, cashReserves]);

  const currencies = useMemo(() => {
    // The currency with the most money first.
    return overview(items).sort((a, b) => b.total.cmp(a.total)).map((o) => o.currency);
  }, [items]);
  const [picked, setCcy] = useState<string>();
  const [span, setSpan] = useState<number>();
  const currency = picked && currencies.includes(picked) ? picked : currencies[0];
  // Built once per change of terms or currency, so the planner can keep its plan between renders. Labels come from
  // fields and templates, which change the terms too.
  const sources = useMemo(() => eligible.filter((t) => accounts.get(t.accountId)?.currency === currency)
    .map((t) => ({ deposit: toDeposit(t, currency!), rules: rulesOf(t, base), label: nameOf(t) })),
  [eligible, accounts, currency, base]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!currency) return <p className="text-muted-foreground text-sm">No terms on accounts with a currency yet.</p>;

  const mine = items.filter((i) => i.currency === currency);
  const mismatchedAccounts = [...accountCoverage.entries()]
    .filter(([id, c]) => c.over && accounts.get(id)?.currency === currency);
  const o = overview(mine)[0];
  const total = o.total.toNumber();
  const rungs = ladder(mine, today).get(currency)!;
  const s = summary.find((x) => x.currency === currency);
  const timing = notes(mine, today);
  const running = mine
    .filter((i) => byId.has(i.depositId) && byId.get(i.depositId)!.start <= today && i.freeOn > today)
    .sort((a, b) => a.freeOn.localeCompare(b.freeOn));

  return (
    <div className="space-y-6">
      {currencies.length > 1 && (
        <div className="flex justify-end">
          <AnimatedToggleGroup variant="secondary" size="sm" items={currencies.map((c) => ({ value: c, label: c }))} value={currency} onValueChange={setCcy} />
        </div>
      )}

      {mismatchedAccounts.length > 0 && (
        <Card className="border-destructive">
          <CardContent className="space-y-2 p-4 text-sm">
            <p>Recorded term principal exceeds the latest Wealthfolio balance. These accounts’ terms are excluded from Need money? until you reconcile the account balance or term records.</p>
            <ul className="list-disc space-y-1 ps-5">
              {mismatchedAccounts.map(([id, c]) => (
                <li key={id}>
                  {accounts.get(id)?.name ?? 'Account'}: <AmountDisplay value={c.inTerms} currency={currency} /> in terms vs{' '}
                  <AmountDisplay value={c.balance} currency={currency} /> balance
                  (<AmountDisplay value={plus(c.inTerms, -c.balance)} currency={currency} /> over).
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Sheet open={planning} onOpenChange={onPlanning}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <div id="planner-panel">
          <SheetHeader>
            <SheetTitle>Need money?</SheetTitle>
            <SheetDescription>
              Say how much and by when: the plan that costs you the least, from cash and maturing terms first, then the terms cheapest to
              break. Nothing is withdrawn or recorded.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pt-2 pb-6">
            <Planner currency={currency} today={today} cash={cash} reserves={reserves} onManageReserves={onSetInflation} focus={planning ? 1 : 0}
              sources={sources} />
          </div>
          </div>
        </SheetContent>
      </Sheet>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {(['available', 'restricted', 'locked'] as const).map((k) => (
              <div key={k}>
                <div className="text-muted-foreground flex items-center gap-2 text-sm">
                  <span className={`inline-block size-2.5 rounded-full ${CLASS[k].bg}`} />
                  {CLASS[k].label} · {pct(o[k].toNumber(), total)}%
                </div>
                <AmountDisplay value={o[k].toNumber()} currency={currency} className="text-xl font-semibold tabular-nums" />
                <div className="text-muted-foreground text-xs">{CLASS[k].what}</div>
                {k === 'available' && sources.length > 0 && (
                  <button type="button" className="text-muted-foreground hover:text-foreground mt-1 text-xs underline" onClick={() => onPlanning(true)}>
                    Need more? Plan a withdrawal
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full" role="img"
            aria-label={(['available', 'restricted', 'locked'] as const).map((k) => `${CLASS[k].label} ${pct(o[k].toNumber(), total)}%`).join(', ')}>
            {(['available', 'restricted', 'locked'] as const).map((k) => (
              <div key={k} className={CLASS[k].bg} style={{ width: `${(o[k].toNumber() / Math.max(total, 1)) * 100}%` }} />
            ))}
          </div>
          {s && (
            <div className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
              <span>Expected interest <AmountDisplay value={s.expectedNet.toNumber()} currency={currency} className="text-foreground" /></span>
              <span>Accrued so far <AmountDisplay value={s.accruedNet.toNumber()} currency={currency} className="text-foreground" /></span>
              <span>Received <AmountDisplay value={received.get(currency) ?? 0} currency={currency} className="text-foreground" /></span>
              {s.averageRatePct && <span>Average rate <span className="text-foreground">{s.averageRatePct.toDecimalPlaces(2).toString()}%</span></span>}
              {s.averageNetYieldPct && <InflationNote yieldPct={s.averageNetYieldPct} inflationPct={inflation?.[currency]} onSet={onSetInflation} />}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">When does your money become available?</CardTitle>
          <p className="text-muted-foreground text-sm">Principal by when it can be had without cost · {currency}</p>
        </CardHeader>
        <CardContent>
          <ul className="space-y-4">
            {rungs.map((r) => (
              <li key={r.id} className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-sm">{r.label}</span>
                  <span className="ms-auto flex items-baseline gap-2 tabular-nums">
                    <span className="text-muted-foreground text-xs">{r.count ? `${r.count} · ${pct(r.principal.toNumber(), total)}%` : ''}</span>
                    <AmountDisplay value={r.principal.toNumber()} currency={currency} className="text-sm font-medium" />
                  </span>
                </div>
                <Progress value={(r.principal.toNumber() / Math.max(total, 1)) * 100} className="h-2" aria-label={`${r.label}: ${pct(r.principal.toNumber(), total)}%`} />
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-4 text-xs">Restricted money counts at its maturity: taking it out sooner costs something.</p>
        </CardContent>
      </Card>

      <MaturityTimeline items={running} terms={byId} today={today} currency={currency} nameOf={nameOf} />

      <ComingIn terms={terms.filter((t) => accounts.get(t.accountId)?.currency === currency)} today={today} base={base} matched={matched}
        currency={currency} months={span ?? fitSpan(running, today)} onMonths={setSpan} nameOf={nameOf} />

      {timing.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Timing</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">{timing.map((n) => <li key={n.kind}>{n.message}</li>)}</ul>
            <p className="text-muted-foreground mt-2 text-xs">For information, not advice.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
