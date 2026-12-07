// "Need money?": the emergency withdrawal planner. It shows the engine's plan (planner.ts) and changes nothing.
import { AmountDisplay, Badge, Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Icons, Label } from '@wealthfolio/ui';
import { addDays, planWithdrawal, type Plan, type PlanCash, type PlanResult, type PlanSource } from '@fructus/engine';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AmountInput } from './AmountInput.tsx';
import { DateField } from './DateField.tsx';
import { plus } from '../lib/engine.ts';

const KIND: Record<'cash' | 'matured' | 'maturing' | 'break', string> = { cash: 'Cash', matured: 'Matured', maturing: 'Matures in time', break: 'Break early' };

export interface CashReserveInfo {
  id: string;
  label: string;
  currency: string;
  amount: number;
  held: number;
  shortfall: number;
}

/**
 * "I need this much by this day": the plan that gives up the least, its alternatives, and what was left out. A
 * recommendation from the engine's simulations; nothing is withdrawn or recorded.
 */
export function Planner({ sources, cash, reserves, onManageReserves, currency, today, focus }: {
  sources: PlanSource[]; cash: PlanCash[]; reserves: CashReserveInfo[]; onManageReserves: () => void;
  currency: string; today: string; focus?: number;
}) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus) return;
    // The planner is the first card of the view: scroll the page to its top so the sticky header doesn't cover it.
    (card.current?.ownerDocument.scrollingElement ?? document.documentElement).scrollTo({ top: 0, behavior: 'smooth' });
    card.current?.querySelector<HTMLInputElement>('#plan-amount')?.focus({ preventScroll: true });
  }, [focus]);
  const [amount, setAmount] = useState('');
  const [by, setBy] = useState(addDays(today, 7));
  const [protectedIds, setProtectedIds] = useState<Set<string>>(() => new Set());
  const protectedCount = sources.filter((s) => protectedIds.has(s.deposit.id)).length;
  // Planning can take a moment with many terms: typing stays responsive, and the plan is kept until an input changes.
  const need = useDeferredValue(amount);
  const day = useDeferredValue(by);
  const { result, error } = useMemo((): { result?: PlanResult; error: string } => {
    if (!need || !(Number(need) > 0)) return { error: '' };
    try {
      const available = sources.filter((s) => !protectedIds.has(s.deposit.id));
      return { result: planWithdrawal(available, cash, { need, currency, today, by: day < today ? today : day }), error: '' };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [sources, protectedIds, cash, need, currency, today, day]);
  const quick: [string, number][] = [['Today', 0], ['In 7 days', 7], ['In 30 days', 30]];
  const kept = reserves.filter((r) => r.currency === currency);
  return (
    <Card ref={card} className="border-primary bg-primary/5">
      <CardHeader className="flex flex-row items-start gap-3 pb-2">
        <div className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
          <Icons.HandCoins className="size-5" />
        </div>
        <div>
          <CardTitle className="text-lg">Need money?</CardTitle>
          <p className="text-muted-foreground text-sm">
            Say how much and by when: the plan that costs you the least, from cash and maturing terms first, then the terms cheapest
            to break. Nothing is withdrawn or recorded.
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {kept.length > 0 && (
          <div className="rounded-md border bg-background p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">Cash kept aside</span>
              <Button variant="ghost" size="sm" onClick={onManageReserves}>Edit reserves</Button>
            </div>
            <ul className="text-muted-foreground mt-1 space-y-1 text-xs">
              {kept.map((r) => (
                <li key={r.id}>
                  {r.label}: <AmountDisplay value={r.amount} currency={currency} /> reserved
                  {r.shortfall > 0 && <> · only <AmountDisplay value={r.held} currency={currency} /> is currently outside terms</>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="plan-amount">Amount ({currency})</Label>
            <AmountInput id="plan-amount" placeholder="50,000,000" value={amount} onChange={setAmount} className="bg-background h-10 w-48 text-base" />
          </div>
          <div className="space-y-1">
            <Label>Needed by</Label>
            <DateField label="Needed by" value={by} onChange={(d) => d && setBy(d < today ? today : d)} className="bg-background w-48" />
          </div>
          <div className="flex gap-1">
            {quick.map(([label, days]) => (
              <Button key={label} size="sm" variant={by === addDays(today, days) ? 'secondary' : 'ghost'} onClick={() => setBy(addDays(today, days))}>{label}</Button>
            ))}
          </div>
        </div>
        {sources.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer">Keep terms untouched in this plan{protectedCount ? ` (${protectedCount})` : ''}</summary>
            <div className="mt-2 space-y-2 rounded-md border p-3">
              <p className="text-muted-foreground text-xs">These terms are excluded only from this plan; this choice is not saved.</p>
              {sources.map((s) => (
                <label key={s.deposit.id} className="flex items-center gap-2">
                  <Checkbox checked={protectedIds.has(s.deposit.id)} onCheckedChange={(checked: boolean) => {
                    setProtectedIds((current) => {
                      const next = new Set(current);
                      if (checked) next.add(s.deposit.id);
                      else next.delete(s.deposit.id);
                      return next;
                    });
                  }} />
                  <span>{s.label ?? s.deposit.id} · <AmountDisplay value={Number(s.deposit.principal)} currency={currency} /></span>
                </label>
              ))}
            </div>
          </details>
        )}
        {error && <p className="text-destructive text-sm">{error}</p>}
        {result && (
          <div className="space-y-4">
            <PlanBlock plan={result.best} currency={currency} need={need} today={today} />
            {result.alternatives.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer">Other ways ({result.alternatives.length})</summary>
                <div className="mt-3 space-y-4">{result.alternatives.map((p) => <PlanBlock key={p.title} plan={p} currency={currency} need={need} today={today} />)}</div>
              </details>
            )}
            {result.notes.length > 0 && <ul className="text-muted-foreground list-disc space-y-0.5 ps-4 text-xs">{result.notes.map((x) => <li key={x}>{x}</li>)}</ul>}
            <p className="text-muted-foreground text-xs">
              Cost is the interest already earned that would be lost plus the contract’s charges. A recommendation from your terms’ rules, not
              advice: check with your bank before breaking a deposit.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PlanBlock({ plan, currency, need, today }: { plan: Plan; currency: string; need: string; today: string }) {
  const money = (x: { toNumber(): number }) => <AmountDisplay value={x.toNumber()} currency={currency} />;
  const charges = plan.steps.reduce((total, s) => plus(total, s.simulation?.penaltyTotal.toNumber() ?? 0), 0);
  const interestDifference = plus(plan.cost.toNumber(), -charges);
  const interestLabel = interestDifference < 0 ? 'Interest gain' : 'Interest forfeited';
  const hasBreaks = plan.steps.some((s) => s.kind === 'break');
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{plan.title}</span>
        <div className="text-end text-sm tabular-nums">
          <div className="text-muted-foreground">
            Cost <span className="text-foreground font-medium">{money(plan.cost)}</span>
            {plan.impact.gt(plan.cost) && <> · vs holding to maturity {money(plan.impact)}</>}
          </div>
          {hasBreaks && (
            <div className="text-muted-foreground text-xs">
              {interestLabel} <AmountDisplay value={Math.abs(interestDifference)} currency={currency} /> · charges <AmountDisplay value={charges} currency={currency} />
            </div>
          )}
        </div>
      </div>
      {!plan.feasible && (
        <p className="text-destructive text-sm">
          Not enough by then: {money(plan.covered)} of {Number(need).toLocaleString()} {currency}{plan.shortfall.gt(0) ? <>, short by {money(plan.shortfall)}</> : null}.
        </p>
      )}
      <ul className="divide-y">
        {plan.steps.map((s) => (
          <li key={`${s.kind}:${s.id}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 text-sm">
            <Badge variant={s.kind === 'break' ? 'warning-subtle' : 'success-subtle'} className="w-32 shrink-0 justify-center font-normal">{KIND[s.kind]}</Badge>
            <div className="min-w-0 basis-40 grow">
              <div className="font-medium">{s.label}</div>
              <div className="text-muted-foreground text-xs">{s.reason}</div>
            </div>
            <div className="ms-auto flex flex-col items-end tabular-nums">
              {s.kind === 'break' ? (
                <>
                  <span>Withdraw {money(s.amount)}</span>
                  <span className="text-muted-foreground text-xs">Net proceeds {money(s.proceeds)}</span>
                  {s.simulation && (
                    <span className="text-muted-foreground text-xs">
                      {s.simulation.interestForfeited.isNegative() ? 'Interest gain' : 'Interest forfeited'}{' '}
                      {money(s.simulation.interestForfeited.abs())} · charges {money(s.simulation.penaltyTotal)}
                    </span>
                  )}
                </>
              ) : money(s.proceeds)}
              <span className="text-muted-foreground text-xs">Available {s.availableOn === today ? 'today' : s.availableOn}</span>
              {s.cost.gt(0) && <span className="text-muted-foreground text-xs">cost {money(s.cost)}</span>}
            </div>
          </li>
        ))}
      </ul>
      {plan.covered.gt(Number(need)) && <p className="text-muted-foreground text-xs">Raises {money(plan.covered)}: a whole deposit gives more than needed.</p>}
    </div>
  );
}
