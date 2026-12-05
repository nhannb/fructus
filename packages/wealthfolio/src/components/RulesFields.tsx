import { Input, Label } from '@wealthfolio/ui';
import { useEffect, useState } from 'react';
import { COMPOUNDING, DAYCOUNT, EARLY_KINDS, formatPairs, parsePairs, PAYOUT } from '../lib/describe.ts';
import { roundingOf } from '@fructus/engine';
import type { EarlyRule, Rules } from '../lib/engine.ts';
import { AmountInput } from './AmountInput.tsx';

// Plain <select>s styled like the kit's inputs: they work the same inside the add-on's sandboxed frame.
const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-2 text-sm';

export function Select<T extends string>({ id, value, options, onChange, disabled }: {
  id: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean;
}) {
  return (
    <select id={id} className={selectClass} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, label]) => (
        <option key={v} value={v}>{label}</option>
      ))}
    </select>
  );
}

type RoundingChoice = '0' | '1' | '2' | '3';
/** Decimal places a payment is rounded to; the rounding mode (half up by default) is kept as it is. */
const ROUNDING: [RoundingChoice, string][] = [['0', 'Whole units (VND, JPY)'], ['1', '1 decimal place'], ['2', 'Cents (2 decimal places)'], ['3', '3 decimal places']];

const entries = <T extends string>(r: Record<T, string>) => Object.entries(r) as [T, string][];

/** A blank early-withdrawal rule of a kind, keeping what it can from the current one. */
function earlyOf(kind: EarlyRule['kind'], e: EarlyRule): EarlyRule {
  switch (kind) {
    case 'demand': return { kind, rate: e.kind === 'demand' ? e.rate : e.kind === 'tiered' ? e.floorRate : 0.1 };
    case 'fraction': return { kind, pct: e.kind === 'fraction' ? e.pct : 80 };
    case 'ratePenalty': return { kind, points: e.kind === 'ratePenalty' ? e.points : 0.5 };
    case 'penaltyMonths': return e.kind === 'penaltyMonths' ? e : { kind, months: 3 };
    case 'tiered': return e.kind === 'tiered' ? e : { kind, by: 'months', floorRate: e.kind === 'demand' ? e.rate : 0, steps: [{ from: 6, keepPct: 50 }] };
    case 'none': return { kind };
  }
}

/** Pairs typed as "6:50, 12:60": the value is kept as typed until it reads right. */
function PairsInput({ id, value, onChange, placeholder }: { id: string; value: [number, number][]; onChange: (v: [number, number][]) => void; placeholder: string }) {
  const [text, setText] = useState(formatPairs(value));
  const [bad, setBad] = useState(false);
  useEffect(() => setText(formatPairs(value)), [JSON.stringify(value)]);
  return (
    <>
      <Input id={id} value={text} placeholder={placeholder} aria-invalid={bad}
        onChange={(e) => {
          setText(e.target.value);
          const p = parsePairs(e.target.value);
          setBad(!p);
          if (p) onChange(p);
        }} />
      {bad && <p className="text-destructive text-xs">Pairs like {placeholder}</p>}
    </>
  );
}

/** The interest rules as form fields. */
export function RulesFields({ value, onChange, idPrefix }: { value: Rules; onChange: (r: Rules) => void; idPrefix: string }) {
  const set = (patch: Partial<Rules>) => onChange({ ...value, ...patch });
  const e = value.early;
  const setE = (x: EarlyRule) => set({ early: x });
  const id = (s: string) => `${idPrefix}-${s}`;
  const num = (v: string) => Math.max(0, Number(v) || 0);
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1">
        <Label htmlFor={id('compounding')}>Compounding</Label>
        <Select id={id('compounding')} value={value.compounding} options={entries(COMPOUNDING)} onChange={(compounding) => set({ compounding })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('daycount')}>Day count</Label>
        <Select id={id('daycount')} value={value.dayCount} options={entries(DAYCOUNT)} onChange={(dayCount) => set({ dayCount })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('payout')}>Interest paid</Label>
        <Select id={id('payout')} value={value.payout} options={entries(PAYOUT)} onChange={(payout) => set({ payout })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('rounding')}>Each payment rounded to</Label>
        <Select id={id('rounding')} value={String(roundingOf(value).decimals) as RoundingChoice} options={ROUNDING}
          onChange={(d) => set({ rounding: { decimals: Number(d), mode: roundingOf(value).mode } })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('tax')}>Tax withheld %</Label>
        <Input id={id('tax')} type="number" step="0.001" min="0" max="100" value={value.taxPct}
          onChange={(ev) => set({ taxPct: Math.min(100, num(ev.target.value)) })} />
      </div>
      <div className="col-span-2 space-y-1">
        <Label htmlFor={id('early')}>Breaking early pays</Label>
        <Select id={id('early')} value={e.kind} options={entries(EARLY_KINDS)} onChange={(k) => setE(earlyOf(k, e))} />
      </div>
      {e.kind === 'demand' && (
        <div className="space-y-1">
          <Label htmlFor={id('demand')}>Demand rate %</Label>
          <Input id={id('demand')} type="number" step="0.01" min="0" value={e.rate} onChange={(ev) => setE({ ...e, rate: num(ev.target.value) })} />
        </div>
      )}
      {e.kind === 'fraction' && (
        <div className="space-y-1">
          <Label htmlFor={id('fraction')}>Share of the interest %</Label>
          <Input id={id('fraction')} type="number" step="1" min="0" max="100" value={e.pct} onChange={(ev) => setE({ ...e, pct: Math.min(100, num(ev.target.value)) })} />
        </div>
      )}
      {e.kind === 'ratePenalty' && (
        <div className="space-y-1">
          <Label htmlFor={id('points')}>Penalty (points)</Label>
          <Input id={id('points')} type="number" step="0.05" min="0" value={e.points} onChange={(ev) => setE({ ...e, points: num(ev.target.value) })} />
        </div>
      )}
      {e.kind === 'penaltyMonths' && (
        <>
          <div className="space-y-1">
            <Label htmlFor={id('pm')}>Months of interest</Label>
            <Input id={id('pm')} type="number" step="1" min="0" value={e.months} onChange={(ev) => setE({ ...e, months: num(ev.target.value) })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id('pmby')}>By term (up to months : months)</Label>
            <PairsInput id={id('pmby')} placeholder="12:3, 36:6" value={(e.byTerm ?? []).map((x) => [x.upToMonths, x.months])}
              onChange={(p) => setE({ ...e, byTerm: p.length ? p.map(([upToMonths, months]) => ({ upToMonths, months })) : undefined })} />
          </div>
        </>
      )}
      <AccessFields value={value} set={set} id={id} />
      {e.kind === 'tiered' && (
        <>
          <div className="space-y-1">
            <Label htmlFor={id('tby')}>Time held counted in</Label>
            <Select id={id('tby')} value={e.by} options={[['months', 'Months'], ['share', '% of the term']]} onChange={(by) => setE({ ...e, by })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id('tfloor')}>Rate before the first step %</Label>
            <Input id={id('tfloor')} type="number" step="0.01" min="0" value={e.floorRate} onChange={(ev) => setE({ ...e, floorRate: num(ev.target.value) })} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label htmlFor={id('tsteps')}>Steps (from : % of the rate kept)</Label>
            <PairsInput id={id('tsteps')} placeholder="6:50, 12:60, 24:80" value={e.steps.map((x) => [x.from, x.keepPct])}
              onChange={(p) => setE({ ...e, steps: p.map(([from, keepPct]) => ({ from, keepPct })) })} />
          </div>
        </>
      )}
    </div>
  );
}

type Basis = 'fixed' | 'withdrawn-pct' | 'annualized-bps';

/** Whether money can come out early, and the contract's charges for it (apart from what happens to the interest). */
function AccessFields({ value, set, id }: { value: Rules; set: (p: Partial<Rules>) => void; id: (s: string) => string }) {
  const a = value.access ?? { early: 'allowed' as const };
  const setA = (patch: Partial<NonNullable<Rules['access']>>) => {
    const next = { ...a, ...patch };
    for (const k of ['noticeDays', 'minHoldingDays'] as const) if (!next[k]) delete next[k];
    set({ access: next.early === 'allowed' && Object.keys(next).length === 1 ? undefined : next });
  };
  const pen = value.penalties ?? [];
  const first = (b: Basis) => pen.find((p) => p.basis === b);
  const setPen = (b: Basis, raw: string) => {
    const n = Number(raw);
    const rest = pen.filter((p) => p !== first(b));
    const old = first(b);
    const made = !raw.trim() || !(n > 0) ? undefined
      : b === 'fixed' ? { ...(old ?? {}), basis: b, amount: String(n) }
      : b === 'withdrawn-pct' ? { ...(old ?? {}), basis: b, pct: Math.min(100, n) }
      : { ...(old ?? {}), basis: b, bps: Math.min(10_000, n) };
    const next = made ? [...rest, made as NonNullable<Rules['penalties']>[number]] : rest;
    set({ penalties: next.length ? next : undefined });
  };
  const shown = (b: Basis) => {
    const p = first(b);
    return !p ? '' : p.basis === 'fixed' ? p.amount : p.basis === 'withdrawn-pct' ? String(p.pct) : String(p.bps);
  };
  const extra = pen.length - (['fixed', 'withdrawn-pct', 'annualized-bps'] as Basis[]).filter((b) => first(b)).length;
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={id('access')}>Withdrawing before maturity</Label>
        <Select id={id('access')} value={a.early} options={[['allowed', 'Allowed'], ['not-allowed', 'Not allowed (locked)']]} onChange={(early) => setA({ early })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('notice')}>Notice (days)</Label>
        <Input id={id('notice')} type="number" step="1" min="0" value={a.noticeDays ?? ''} placeholder="0"
          onChange={(ev) => setA({ noticeDays: Math.max(0, Math.round(Number(ev.target.value) || 0)) })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('hold')}>No withdrawal in the first (days)</Label>
        <Input id={id('hold')} type="number" step="1" min="0" value={a.minHoldingDays ?? ''} placeholder="0"
          onChange={(ev) => setA({ minHoldingDays: Math.max(0, Math.round(Number(ev.target.value) || 0)) })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('fee')}>Fee for withdrawing early</Label>
        <AmountInput id={id('fee')} value={shown('fixed')} placeholder="None" onChange={(v) => setPen('fixed', v)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('feepct')}>Fee, % of the amount withdrawn</Label>
        <Input id={id('feepct')} type="number" step="0.01" min="0" max="100" value={shown('withdrawn-pct')} placeholder="None" onChange={(ev) => setPen('withdrawn-pct', ev.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={id('bps')}>Break cost, basis points a year left</Label>
        <Input id={id('bps')} type="number" step="1" min="0" value={shown('annualized-bps')} placeholder="None" onChange={(ev) => setPen('annualized-bps', ev.target.value)} />
      </div>
      <p className="text-muted-foreground col-span-2 text-xs">
        Charges are reported apart from interest; they are never recorded as negative interest.
        {extra > 0 && ` This template has ${extra} more charge(s) from a rule pack; they apply as imported.`}
      </p>
    </>
  );
}
