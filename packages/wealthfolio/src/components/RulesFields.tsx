import { AnimatedToggleGroup, Button, Icons, Input, Label } from '@wealthfolio/ui';
import { useEffect, useRef, useState } from 'react';
import { COMPOUNDING, DAYCOUNT, describeEarly, EARLY_KINDS, formatPairs, parsePairs, PAYOUT } from '../lib/describe.ts';
import { rulesFromJson, rulesToJson } from '../lib/rules-json.ts';
import { resolveEarly, roundingOf, type ResolvedEarlyRule } from '@fructus/engine';
import type { EarlyRule, Rules } from '../lib/engine.ts';
import { AmountInput } from './AmountInput.tsx';

// Plain <select>s with the kit's own input classes (height, border, background, radius, focus ring), so they match the
// inputs beside them in either theme; they work the same inside the add-on's sandboxed frame.
const selectClass = 'border-(color:--field-border) bg-input-bg dark:bg-input/30 h-input-height shadow-(--field-shadow) '
  + 'rounded-(--control-radius) w-full min-w-0 border px-3 text-base md:text-sm outline-none focus-visible:outline-solid '
  + 'focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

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

const roundedTo = (d: number) => (d === 0 ? 'whole units' : d === 2 ? 'cents' : d === 1 ? '1 decimal place' : `${d} decimal places`);

const entries = <T extends string>(r: Record<T, string>) => Object.entries(r) as [T, string][];

type TimeHeld = Extract<ResolvedEarlyRule, { kind: 'tiered' }>;

/** The editor works on the rule as the engine reads it: one rate-for-the-time-held rule, with optional steps. */
const KIND_OPTIONS: [ResolvedEarlyRule['kind'], string][] = [
  ['tiered', 'A rate for the time held (demand rate, optional steps)'], ['fraction', EARLY_KINDS.fraction],
  ['ratePenalty', EARLY_KINDS.ratePenalty], ['penaltyMonths', EARLY_KINDS.penaltyMonths]
];

/** A blank early-withdrawal rule of a kind, keeping what it can from the current one. */
function earlyOf(kind: ResolvedEarlyRule['kind'], e: ResolvedEarlyRule): ResolvedEarlyRule {
  switch (kind) {
    case 'tiered': return e.kind === 'tiered' ? e : { kind, by: 'months', floorRate: 0.1, steps: [] };
    case 'fraction': return { kind, pct: e.kind === 'fraction' ? e.pct : 80 };
    case 'ratePenalty': return { kind, points: e.kind === 'ratePenalty' ? e.points : 0.5 };
    case 'penaltyMonths': return e.kind === 'penaltyMonths' ? e : { kind, months: 3 };
  }
}

/** The rule in its shortest spelling, as a person would write it: a rate with no steps is `demand`, or `none` at 0. */
function shorthand(e: ResolvedEarlyRule): EarlyRule {
  if (e.kind !== 'tiered' || e.steps.length) return e;
  return e.floorRate > 0 ? { kind: 'demand', rate: e.floorRate } : { kind: 'none' };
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

type Mode = 'builder' | 'json';

/** Whether the rules use anything only the Advanced section shows, so it opens already expanded. */
function needsAdvanced(r: Rules): boolean {
  const a = r.access;
  const e = resolveEarly(r.early);
  return e.kind !== 'tiered' || e.steps.length > 0 || !!(a?.noticeDays || a?.minHoldingDays || a?.partial) || !!r.penalties?.length;
}

/**
 * The interest rules, in a visual builder (the fields most terms differ by, and an Advanced section for the rest) or
 * as JSON (the rule file format, to copy and paste). The common early-withdrawal rule, a rate for the time held, sits
 * at the top: it is the demand rate, and no interest at 0; its optional steps are under Advanced.
 */
export function RulesFields({ value, onChange, idPrefix }: { value: Rules; onChange: (r: Rules) => void; idPrefix: string }) {
  const [mode, setMode] = useState<Mode>('builder');
  const [open, setOpen] = useState(() => needsAdvanced(value));
  const set = (patch: Partial<Rules>) => onChange({ ...value, ...patch });
  const e = resolveEarly(value.early);
  const setE = (x: ResolvedEarlyRule) => set({ early: shorthand(x) });
  const id = (s: string) => `${idPrefix}-${s}`;
  const num = (v: string) => Math.max(0, Number(v) || 0);
  const locked = value.access?.early === 'not-allowed';
  const Chevron = open ? Icons.ChevronDown : Icons.ChevronRight;

  return (
    <div className="space-y-3">
      <AnimatedToggleGroup variant="secondary" size="xs" value={mode} onValueChange={(m: Mode) => {
          setMode(m);
          // Rules pasted as JSON may use what only Advanced shows.
          if (m === 'builder' && needsAdvanced(value)) setOpen(true);
        }}
        items={[{ value: 'builder', label: 'Visual builder' }, { value: 'json', label: 'JSON' }]} />
      {mode === 'json' && <JsonRules value={value} onChange={onChange} id={id('json')} />}
      {mode === 'builder' && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={id('compounding')}>Compounding</Label>
            <Select id={id('compounding')} value={value.compounding} options={entries(COMPOUNDING)} onChange={(compounding) => set({ compounding })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id('payout')}>Interest paid</Label>
            <Select id={id('payout')} value={value.payout} options={entries(PAYOUT)} onChange={(payout) => set({ payout })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id('tax')}>Tax withheld %</Label>
            <Input id={id('tax')} type="number" step="0.001" min="0" max="100" value={value.taxPct}
              onChange={(ev) => set({ taxPct: Math.min(100, num(ev.target.value)) })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id('access')}>Withdrawing before maturity</Label>
            <Select id={id('access')} value={locked ? 'not-allowed' : 'allowed'} options={[['allowed', 'Allowed'], ['not-allowed', 'Not allowed (locked)']]}
              onChange={(early) => {
                const next = { ...(value.access ?? {}), early };
                set({ access: early === 'allowed' && Object.keys(next).length === 1 ? undefined : next });
              }} />
          </div>
          {!locked && e.kind === 'tiered' && <FloorRate e={e} setE={setE} id={id('demand')} num={num} />}

          <div className="col-span-2 space-y-1 border-t pt-3">
            <button type="button" className="flex items-center gap-1 text-sm font-medium" aria-expanded={open} onClick={() => setOpen(!open)}>
              <Chevron className="h-4 w-4" /> Advanced
            </button>
            {!open && (
              <p className="text-muted-foreground text-xs">
                Day count {DAYCOUNT[value.dayCount]}; each payment rounded to {roundedTo(roundingOf(value).decimals)}.
                {!locked && (e.kind !== 'tiered' || e.steps.length > 0) && ` Breaking early pays ${describeEarly(value.early)}.`}
                {value.penalties?.length ? ` ${value.penalties.length} early-withdrawal charge(s).` : ''}
              </p>
            )}
          </div>
          {open && (
            <>
              <div className="space-y-1">
                <Label htmlFor={id('daycount')}>Day count</Label>
                <Select id={id('daycount')} value={value.dayCount} options={entries(DAYCOUNT)} onChange={(dayCount) => set({ dayCount })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={id('rounding')}>Each payment rounded to</Label>
                <Select id={id('rounding')} value={String(roundingOf(value).decimals) as RoundingChoice} options={ROUNDING}
                  onChange={(d) => set({ rounding: { decimals: Number(d), mode: roundingOf(value).mode } })} />
              </div>
              <Heading>Breaking early</Heading>
              <div className="col-span-2 space-y-1">
                <Label htmlFor={id('early')}>Interest paid when broken early</Label>
                <Select id={id('early')} value={e.kind} options={KIND_OPTIONS}
                  onChange={(k) => setE(earlyOf(k, e))} />
              </div>
              {locked && e.kind === 'tiered' && <FloorRate e={e} setE={setE} id={id('demand')} num={num} />}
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
              {e.kind === 'tiered' && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor={id('tsteps')}>Steps (from : % of the rate kept)</Label>
                    <PairsInput id={id('tsteps')} placeholder="6:50, 12:60, 24:80" value={e.steps.map((x) => [x.from, x.keepPct])}
                      onChange={(p) => setE({ ...e, steps: p.map(([from, keepPct]) => ({ from, keepPct })) })} />
                    <p className="text-muted-foreground text-xs">Optional. Held long enough, a share of the contract rate instead of the demand rate.</p>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id('tby')}>Time held counted in</Label>
                    <Select id={id('tby')} value={e.by} options={[['months', 'Months'], ['share', '% of the term']]} disabled={!e.steps.length}
                      onChange={(by) => setE({ ...e, by })} />
                  </div>
                </>
              )}
              <Heading>Withdrawals and fees</Heading>
              <AccessFields value={value} set={set} id={id} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The rate paid for the time held when broken early: the demand rate, or with steps, the rate before the first one. */
function FloorRate({ e, setE, id, num }: { e: TimeHeld; setE: (x: ResolvedEarlyRule) => void; id: string; num: (v: string) => number }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{e.steps.length ? 'Rate if broken before the first step %' : 'Rate if broken early %'}</Label>
      <Input id={id} type="number" step="0.01" min="0" value={e.floorRate} onChange={(ev) => setE({ ...e, floorRate: num(ev.target.value) })} />
      <p className="text-muted-foreground text-xs">The demand rate, for the time held. 0 means no interest.</p>
    </div>
  );
}

const Heading = ({ children }: { children: string }) => <p className="col-span-2 pt-1 text-sm font-medium">{children}</p>;

/** The rules as JSON: applied as soon as they read right; until then the last good rules are kept. */
function JsonRules({ value, onChange, id }: { value: Rules; onChange: (r: Rules) => void; id: string }) {
  const [text, setText] = useState(() => rulesToJson(value));
  const [errors, setErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // The add-on's sandboxed frame may not get the clipboard API: select the text and copy the old way.
      area.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="space-y-2">
      <textarea ref={area} id={id} rows={14} spellCheck={false} aria-label="Rules as JSON" aria-invalid={errors.length > 0}
        className="bg-background w-full rounded-md border p-2 font-mono text-xs" value={text}
        onChange={(ev) => {
          setText(ev.target.value);
          const r = rulesFromJson(ev.target.value);
          setErrors(r.ok ? [] : r.errors);
          if (r.ok) onChange(r.rules);
        }} />
      {errors.length > 0 && (
        <ul className="text-destructive space-y-1 text-xs">
          {errors.slice(0, 8).map((x) => <li key={x}>{x}</li>)}
          <li className="text-muted-foreground">Until it reads right, the last valid rules are kept.</li>
        </ul>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">The rule file format: paste a rule from a rule pack, or copy these to share.</p>
        <Button type="button" variant="outline" size="sm" onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
      </div>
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
