// Money in and out of a term, edited where the term is: a grid nested under the term's row, as Wealthfolio's Activities
// page edits its activities (the kit's DataGrid). Each row is money added (a top-up) or taken out (a withdrawal). Click
// a cell to change it, "Add row" for another, select rows to delete them; nothing is saved until Save, and the impact
// preview shows what the unsaved changes do to the term's interest.
import type { ColumnDef } from '@tanstack/react-table';
import { AmountDisplay, Button, Checkbox, DataGrid, useDataGrid, type CellValidationState } from '@wealthfolio/ui';
import { accessOf } from '@fructus/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  calculation, moneyProblem, parseChild, parseWithdrawal, rulesOf, type ChildTerm, type Rules, type Term, type WithdrawalRecord
} from '../lib/engine.ts';
import { impactOfChange } from '../lib/impact.ts';
import { ImpactChart, ImpactFigure, ImpactFigures } from './ImpactChart.tsx';

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export type Kind = 'in' | 'out';

/** What a term's money in and out is: its top-ups and its withdrawals. */
export interface Money {
  children: ChildTerm[];
  withdrawals: WithdrawalRecord[];
}

/** One grid row as typed, possibly not valid yet. */
interface Draft {
  id: string;
  kind: Kind;
  date: string;
  amount: number | null;
  /** Money in only: blank is the term's rate. */
  rate: number | null;
}

type Parsed = { kind: 'in'; item: ChildTerm } | { kind: 'out'; item: WithdrawalRecord } | { errors: string[] };

const fromChild = (u: ChildTerm): Draft => ({ id: u.id, kind: 'in', date: u.start, amount: u.amount, rate: u.rate ?? null });
const fromWithdrawal = (w: WithdrawalRecord): Draft => ({ id: w.id, kind: 'out', date: w.date, amount: w.amount, rate: null });
const draftsOf = (t: Term): Draft[] =>
  [...(t.children ?? []).map(fromChild), ...(t.withdrawals ?? []).map(fromWithdrawal)].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
const num = (x: number | null) => (x == null ? '' : String(x));
function parse(t: Term, d: Draft): Parsed {
  if (d.kind === 'in') {
    const r = parseChild(t, { amount: num(d.amount), start: d.date, rate: num(d.rate) }, d.id);
    return r.child ? { kind: 'in', item: r.child } : { errors: r.errors };
  }
  const r = parseWithdrawal(t, { amount: num(d.amount), date: d.date }, d.id);
  if (r.errors) return { errors: r.errors };
  return d.rate == null ? { kind: 'out', item: r.withdrawal } : { errors: ['Rate: only for money in; clear it.'] };
}
const isBlank = (d: Draft) => d.amount == null && d.rate == null;
const keyIn = (u: ChildTerm) => JSON.stringify(['in', u.id, u.start, u.amount, u.rate ?? null]);
const keyOut = (w: WithdrawalRecord) => JSON.stringify(['out', w.id, w.date, w.amount]);
const keyOf = (p: Parsed) => ('errors' in p ? undefined : p.kind === 'in' ? keyIn(p.item) : keyOut(p.item));
const dateOf = (p: Parsed) => ('errors' in p ? '' : p.kind === 'in' ? p.item.start : p.item.date);
const byDate = <T,>(on: (x: T) => string) => (a: T, b: T) => (on(a) < on(b) ? -1 : on(a) > on(b) ? 1 : 0);

/** Which cell each message is about (they start with the field's name). */
const CELL_OF: Record<string, keyof Draft> = { Amount: 'amount', Date: 'date', Rate: 'rate' };

export function MoneyPanel({ term, base, today, currency, adding, readOnly, onSave, onClose }: {
  term: Term; base: Rules; today: string; currency: string;
  /** Opened from the term's menu: start with a blank row of this kind. */
  adding?: Kind;
  /** A due term: its money in and out is shown, not changed. */
  readOnly?: boolean;
  onSave: (money: Money) => void;
  onClose: () => void;
}) {
  const savedKey = JSON.stringify([term.children ?? [], term.withdrawals ?? []]);
  const blank = (kind: Kind): Draft => ({ id: newId(), kind, date: today > term.start ? today : '', amount: null, rate: null });
  const [rows, setRows] = useState<Draft[]>(() => [...draftsOf(term), ...(adding && !readOnly ? [blank(adding)] : [])]);
  // Saved (or changed elsewhere): show what is stored now. Not on the first render, which keeps the blank row.
  const shownKey = useRef(savedKey);
  useEffect(() => {
    if (shownKey.current === savedKey) return;
    shownKey.current = savedKey;
    setRows(draftsOf(term));
  }, [savedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsed = rows.map((d) => parse(term, d));
  const children = parsed.flatMap((p) => ('kind' in p && p.kind === 'in' ? [p.item] : [])).sort(byDate((u) => u.start));
  const withdrawals = parsed.flatMap((p) => ('kind' in p && p.kind === 'out' ? [p.item] : [])).sort(byDate((w) => w.date));
  const preview: Term = (() => {
    const { children: _c, withdrawals: _w, ...rest } = term;
    return { ...rest, ...(children.length ? { children } : {}), ...(withdrawals.length ? { withdrawals } : {}) };
  })();
  // Together they must fit: a withdrawal takes less than what the term holds on its day. The engine says which one.
  const problem = moneyProblem(preview);
  const over = problem?.match(/^withdrawals\[(\d+)\]\.principal: less than what is in on (\S+) \(([^)]+)\)/);
  const overId = over ? withdrawals[Number(over[1])]?.id : undefined;
  const errorsOf = new Map(rows.map((d, i) => {
    const own = 'errors' in parsed[i] ? (parsed[i] as { errors: string[] }).errors : [];
    return [d.id, d.id === overId ? [...own, `Amount: less than the ${Number(over![3]).toLocaleString()} in the term on ${over![2]}.`] : own];
  }));
  const invalid = rows.filter((d) => errorsOf.get(d.id)!.length).length + (problem && !overId ? 1 : 0);
  // What to fix, from rows with something typed in them: a blank new row only waits for its amount.
  const problems = [...new Set([...rows.flatMap((d) => (isBlank(d) ? [] : errorsOf.get(d.id)!)), ...(problem && !overId ? [problem] : [])])];

  // Rows added or changed, and saved ones deleted: what Save would write.
  const savedKeys = new Map([...(term.children ?? []).map((u) => [u.id, keyIn(u)] as const), ...(term.withdrawals ?? []).map((w) => [w.id, keyOut(w)] as const)]);
  const unsaved = rows.filter((d, i) => savedKeys.get(d.id) === undefined || savedKeys.get(d.id) !== keyOf(parsed[i])).length
    + [...savedKeys.keys()].filter((id) => !rows.some((d) => d.id === id)).length;
  const changed = unsaved > 0;
  // What the valid rows do to the term, against what is saved, from the first day that changed.
  const changedDays = [
    ...parsed.filter((p, i) => !('errors' in p) && savedKeys.get(rows[i].id) !== keyOf(p)).map(dateOf),
    ...(term.children ?? []).filter((u) => !children.some((x) => keyIn(x) === keyIn(u))).map((u) => u.start),
    ...(term.withdrawals ?? []).filter((w) => !withdrawals.some((x) => keyOut(x) === keyOut(w))).map((w) => w.date)
  ].sort();
  const impact = changedDays.length && !problem ? impactOfChange(term, preview, base, changedDays[0]) : undefined;
  const settled = !problem && withdrawals.length ? calculation(preview, today, base).withdrawals : [];
  const access = accessOf(rulesOf(term, base));
  const ruleSays = withdrawals.length && (access.early === 'not-allowed' || !access.partial)
    ? 'The term’s rules don’t allow taking part of the money out early. A withdrawal you record here is calculated as the bank did it, by the early-withdrawal rule.'
    : undefined;

  const columns = useMemo<ColumnDef<Draft>[]>(() => [
    {
      id: 'select',
      size: 40,
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      header: ({ table }) => (
        <Checkbox aria-label="Select all" checked={table.getIsAllRowsSelected()} indeterminate={table.getIsSomeRowsSelected()}
          onCheckedChange={(v: boolean) => table.toggleAllRowsSelected(v)} />
      ),
      cell: ({ row, table }) => (
        <div className="flex h-full items-center justify-center">
          <Checkbox aria-label="Select row" checked={row.getIsSelected()}
            onCheckedChange={(v: boolean) => table.options.meta?.onRowSelect?.(row.index, v, false)} />
        </div>
      )
    },
    {
      id: 'kind', accessorKey: 'kind', header: 'Type', size: 130, enableSorting: false,
      meta: { label: 'Type', cell: { variant: 'select', options: [{ label: 'Money in', value: 'in' }, { label: 'Money out', value: 'out' }] } }
    },
    { id: 'date', accessorKey: 'date', header: 'On', size: 140, enableSorting: false, meta: { label: 'On', cell: { variant: 'date' } } },
    {
      id: 'amount', accessorKey: 'amount', header: 'Amount', size: 160, enableSorting: false,
      meta: { label: 'Amount', cell: { variant: 'number', min: 0 } }
    },
    {
      id: 'rate', accessorKey: 'rate', header: 'Rate %', size: 130, enableSorting: false,
      meta: {
        label: 'Rate %', renderKey: term.rate, getRenderKey: (d) => d.kind,
        cell: {
          variant: 'number', min: 0, max: 100, step: 0.01,
          valueRenderer: (v, d) => ((d as Draft).kind === 'out' && (v == null || v === '')
            ? <span className="text-muted-foreground">—</span>
            : v == null || v === '' ? <span className="text-muted-foreground">{term.rate} (term’s)</span> : `${v}`)
        }
      }
    }
  ], [term.rate]);

  const grid = useDataGrid<Draft>({
    data: rows,
    columns,
    getRowId: (d) => d.id,
    enableRowSelection: !readOnly,
    readOnly,
    rowHeight: 'short',
    onDataChange: (next) => setRows(next),
    onRowAdd: readOnly ? undefined : () => {
      // A new row is of the kind of the last one: several top-ups, or several withdrawals, in a row.
      setRows((r) => [...r, blank(r.at(-1)?.kind ?? 'in')]);
      return { rowIndex: rows.length, columnId: 'amount' };
    },
    onRowsDelete: (_, indices) => setRows((r) => r.filter((_d, i) => !indices.includes(i))),
    meta: {
      // A cell's problem, once the row has something in it: a blank new row isn't an error yet.
      getCellState: (rowIndex: number, columnId: string): CellValidationState | null => {
        const d = rows[rowIndex];
        if (!d || isBlank(d)) return null;
        const messages = (errorsOf.get(d.id) ?? []).filter((m) => CELL_OF[m.split(':')[0]] === columnId);
        return messages.length ? { type: 'error', messages } : null;
      }
    }
  });
  const selected = grid.table.getSelectedRowModel().rows;
  const removeSelected = () => {
    const ids = new Set(selected.map((r) => r.original.id));
    setRows((r) => r.filter((d) => !ids.has(d.id)));
    grid.table.resetRowSelection();
  };
  const discard = () => { setRows(draftsOf(term)); grid.table.resetRowSelection(); };

  return (
    <div className="space-y-3 py-1" data-money="">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-48 flex-1">
          <div className="text-sm font-medium">Money in and out</div>
          <p className="text-muted-foreground text-xs">
            {readOnly
              ? 'Money added and taken out during the term. The term is due: renew or close it to change its money.'
              : 'Money in earns interest from its own day and matures with the term; leave its rate blank to use the term’s. Money out comes from every part of the term in proportion, and is paid what the early-withdrawal rule gives it. Record the money itself in Wealthfolio as usual.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selected.length > 0 && (
            <Button size="sm" variant="outline" className="text-destructive" onClick={removeSelected}>
              Delete {selected.length}
            </Button>
          )}
          {changed && !readOnly ? (
            <>
              <span className="text-muted-foreground text-xs">{unsaved} unsaved change{unsaved > 1 ? 's' : ''}</span>
              <Button size="sm" variant="ghost" onClick={discard}>Discard</Button>
              <Button size="sm" disabled={invalid > 0} onClick={() => onSave({ children, withdrawals })}>Save</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
          )}
        </div>
      </div>

      <DataGrid {...grid} height={280} stretchColumns />

      {invalid > 0 && (
        <p className={`text-xs ${problems.length ? 'text-destructive' : 'text-muted-foreground'}`}>
          {problems.length ? `Fix before saving: ${problems.join(' ')}` : 'Type the new row’s amount, or delete the row.'}
        </p>
      )}
      {ruleSays && <p className="text-muted-foreground text-xs">{ruleSays}</p>}

      {settled.length > 0 && (
        <ul className="text-muted-foreground space-y-0.5 text-xs tabular-nums">
          {settled.map((w) => (
            <li key={`${w.date}-${w.principal.toString()}`}>
              Taken out on {w.date}: <AmountDisplay value={w.principal.toNumber()} currency={currency} />, with{' '}
              <span className={w.net.isNegative() ? 'text-destructive' : 'text-foreground'}>
                <AmountDisplay value={w.net.toNumber()} currency={currency} />
              </span>{' '}
              of interest settled that day
              {w.paidNet.isZero() ? '' : <> (<AmountDisplay value={w.ruleNet.toNumber()} currency={currency} /> by the early-withdrawal rule, less <AmountDisplay value={w.paidNet.toNumber()} currency={currency} /> it was already paid)</>}.
            </li>
          ))}
        </ul>
      )}

      {impact && (
        <div className="space-y-3 rounded-md border p-3">
          <ImpactFigures>
            <ImpactFigure label="Interest at maturity now" value={impact.before} currency={currency} />
            <ImpactFigure label="With your changes" value={impact.after} currency={currency} />
            <ImpactFigure label={impact.change >= 0 ? 'Extra interest' : 'Interest lost'} value={impact.change} currency={currency} tone={impact.change >= 0 ? 'gain' : 'loss'} />
          </ImpactFigures>
          <ImpactChart impact={impact} today={today} tone={impact.change >= 0 ? 'gain' : 'loss'} afterLabel="With your changes" />
          <p className="text-muted-foreground text-xs">
            Interest earned after tax, from the term’s start to its maturity, with what withdrawals settle on their day. Nothing is saved until you press Save.
          </p>
        </div>
      )}
    </div>
  );
}
