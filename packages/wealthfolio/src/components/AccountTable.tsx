// One account's terms, as Wealthfolio's own tables draw them (the Holdings page's "Assets and liabilities" table, 3.13):
// the kit's DataTable markup with sortable column headers, numbers aligned to the end with details stacked under them in
// small muted text, and the row's actions in a "⋮" menu that shows on hover. A term's money in and out opens under its
// row, in a nested grid edited like the Activities page (MoneyPanel); the kit's DataTable has no expanding rows, so the table is
// drawn here with the same parts.
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import {
  AmountDisplay, Badge, Button, Card, DataTableColumnHeader, DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, Icons, Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from '@wealthfolio/ui';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { Paid } from '../lib/matching.ts';
import { principalOf, type Payment, type Rules, type Term } from '../lib/engine.ts';
import type { FieldDef } from '../lib/settings.ts';
import type { Template } from '../lib/templates.ts';
import { rowOf, STATUS, statusLabel, type Row } from './rows.ts';
import { MoneyPanel, type Kind, type Money } from './MoneyPanel.tsx';

// The host's own row-actions trigger (holdings-table-styles.ts): shown on row hover or focus, always on touch screens.
const ROW_ACTIONS_TRIGGER =
  'in-[tr:hover]:opacity-100 in-[tr:focus-within]:opacity-100 aria-expanded:opacity-100 opacity-0 transition-opacity focus-visible:opacity-100 [@media(hover:none)]:opacity-100';

/** Terms whose money in and out is open, and the kind of blank row each was opened with (from the menu). */
export type Open = Map<string, { adding?: Kind }>;

/** A term has money in or out to show, or can take some. */
export const hasMoney = (x: Row) => x.f.state !== 'due' || Boolean(x.t.children?.length || x.t.withdrawals?.length);

/** "incl. 2 top-ups · 1 withdrawal": what the Amount is made of, or nothing. */
export function moneyNote(t: Term): string | undefined {
  const parts = [
    t.children?.length ? `incl. ${t.children.length} top-up${t.children.length > 1 ? 's' : ''}` : '',
    t.withdrawals?.length ? `${t.withdrawals.length} withdrawal${t.withdrawals.length > 1 ? 's' : ''}` : ''
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

interface Props {
  terms: Term[];
  currency: string;
  today: string;
  base: Rules;
  matched: Map<string, Paid>;
  lateAfterDays: number;
  ownTemplates: Template[];
  recordInterest: boolean;
  recording: boolean;
  onRenew: (t: Term) => void;
  onEdit: (t: Term) => void;
  onDelete: (t: Term) => void;
  onRecord: (t: Term, p: Payment) => void;
  onUpgrade: (t: Term) => void;
  /** Opens the early-withdrawal simulation; the menu item shows only when given. */
  onSimulate?: (t: Term) => void;
  /** Saves a term's money in and out; without it they can't be opened. */
  onSaveMoney?: (t: Term, money: Money) => void;
  fields: FieldDef[];
  templateName: (t: Term) => string;
}

const sub = 'text-muted-foreground text-xs';
const num = 'flex flex-col items-end tabular-nums';

export function AccountTable({ terms, currency, today, base, matched, lateAfterDays, ownTemplates, recordInterest, recording, onRenew, onEdit, onDelete, onRecord, onUpgrade, onSimulate, onSaveMoney, fields, templateName }: Props) {
  const [open, setOpen] = useState<Open>(new Map());
  // Opened from the menu: starts with a blank row of that kind (an open one stays as it is).
  const toggle = (t: Term, adding?: Kind) => setOpen((o) => {
    const n = new Map(o);
    if (n.has(t.id)) { if (!adding) n.delete(t.id); } else n.set(t.id, { adding });
    return n;
  });
  const onMoney = onSaveMoney ? (t: Term, kind: Kind) => toggle(t, kind) : undefined;
  const rows = useMemo<Row[]>(() => terms.map((t) => rowOf(t, { today, base, matched, lateAfterDays, recordInterest, ownTemplates })),
    [terms, today, base, matched, lateAfterDays, recordInterest, ownTemplates]);
  const shown = fields.filter((f) => f.column);

  const columns = useMemo<ColumnDef<Row>[]>(() => [
    // The first shown field, with the template under it; with none shown, the template.
    {
      id: shown[0] ? `field-${shown[0].id}` : 'template',
      accessorFn: (x) => (shown[0] ? x.t.fields?.[shown[0].id] ?? '' : templateName(x.t)),
      header: ({ column }) => <DataTableColumnHeader column={column} title={shown[0]?.label ?? 'Template'} />,
      cell: ({ row: { original: x } }) => (
        <div className="flex items-center gap-1">
          {onSaveMoney && (hasMoney(x) ? (
            <Button variant="ghost" size="icon" className="-ms-2 h-6 w-6 shrink-0" aria-expanded={open.has(x.t.id)}
              aria-label={open.has(x.t.id) ? 'Hide money in and out' : 'Show money in and out'} onClick={() => toggle(x.t)}>
              <Icons.ChevronRight className={`h-4 w-4 transition-transform ${open.has(x.t.id) ? 'rotate-90' : ''}`} />
            </Button>
          ) : <span className="-ms-2 h-6 w-6 shrink-0" />)}
        <div className="flex flex-col">
          <span className="text-sm font-semibold">
            {shown[0] ? x.t.fields?.[shown[0].id] || <span className="text-muted-foreground font-normal">—</span> : templateName(x.t)}
          </span>
          {shown[0] && <span className={`${sub} max-w-56 truncate`} title={templateName(x.t)}>{templateName(x.t)}</span>}
        </div>
        </div>
      ),
      enableSorting: true
    } as ColumnDef<Row>,
    ...shown.slice(1).map((d): ColumnDef<Row> => ({
      id: `field-${d.id}`,
      accessorFn: (x) => (d.type === 'number' ? Number(x.t.fields?.[d.id] ?? NaN) : x.t.fields?.[d.id] ?? ''),
      header: ({ column }) => <DataTableColumnHeader column={column} title={d.label} className={d.type === 'number' ? 'justify-end' : undefined} />,
      cell: ({ row: { original: x } }) => (
        <div className={d.type === 'number' ? 'text-end tabular-nums text-sm' : 'text-sm'}>{x.t.fields?.[d.id] || <span className="text-muted-foreground">—</span>}</div>
      ),
      enableSorting: true
    })),
    {
      id: 'amount',
      accessorFn: (x) => principalOf(x.t),
      header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" className="justify-end" />,
      cell: ({ row: { original: x } }) => (
        <div className={num}>
          <AmountDisplay value={principalOf(x.t)} currency={currency} />
          {moneyNote(x.t) ? <span className={sub}>{moneyNote(x.t)}</span> : null}
          {x.t.history?.length ? <span className={sub}>renewed {x.t.history.length}×</span> : null}
        </div>
      ),
      enableSorting: true
    },
    {
      id: 'rate',
      accessorFn: (x) => x.f.apy,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Rate" className="justify-end" />,
      cell: ({ row: { original: x } }) => (
        <div className={num}>
          <span className="text-sm">{x.t.rate}%</span>
          {x.r.compounding !== 'simple' && <span className={sub}>APY {x.f.apy.toFixed(2)}%</span>}
        </div>
      ),
      enableSorting: true
    },
    {
      id: 'due',
      accessorFn: (x) => x.f.due,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Due" />,
      cell: ({ row: { original: x } }) => (
        <div className="flex flex-col whitespace-nowrap tabular-nums">
          <span className="text-sm">{x.f.due}</span>
          <span className={sub}>
            {x.t.months} months from {x.t.start}{x.f.state === 'running' ? ` · ${x.f.daysLeft} days left` : ''}
          </span>
        </div>
      ),
      enableSorting: true
    },
    {
      id: 'earned',
      accessorFn: (x) => x.f.earnedNet,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Earned" className="justify-end" />,
      cell: ({ row: { original: x } }) => (
        <div className={num}>
          <AmountDisplay value={x.f.earnedNet} currency={currency} />
          {x.f.state === 'running' && (
            <span className={sub} title="Interest if the term were broken today, by its early-withdrawal rule">
              if broken: <AmountDisplay value={x.f.ifBrokenToday} currency={currency} />
            </span>
          )}
        </div>
      ),
      enableSorting: true
    },
    {
      id: 'atMaturity',
      accessorFn: (x) => x.f.atMaturityNet,
      header: ({ column }) => <DataTableColumnHeader column={column} title="At maturity" className="justify-end" />,
      cell: ({ row: { original: x } }) => (
        <div className={num}>
          <AmountDisplay value={x.f.atMaturityNet} currency={currency} />
          {x.r.taxPct > 0 && <span className={sub}>after {x.r.taxPct}% tax</span>}
        </div>
      ),
      enableSorting: true
    },
    {
      id: 'status',
      accessorFn: (x) => STATUS[x.st].rank,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
      cell: ({ row: { original: x } }) => (
        <div className="flex flex-col items-start gap-1">
          <Badge variant={STATUS[x.st].variant} className="font-normal">{statusLabel(x)}</Badge>
          {x.missed.length > 0 && <span className="text-destructive text-xs">{x.missed.length} payout(s) not recorded</span>}
        </div>
      ),
      enableSorting: true
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row: { original: x } }) => (
        <RowActions x={x} recording={recording} onRenew={onRenew} onEdit={onEdit} onDelete={onDelete} onRecord={onRecord} onUpgrade={onUpgrade} onSimulate={onSimulate} onMoney={onMoney} />
      )
    }
  ], [currency, recording, onRenew, onEdit, onDelete, onRecord, onUpgrade, onSimulate, onSaveMoney, open, shown, templateName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Not kept between visits: the add-on's sandbox has an opaque origin.
  const [sorting, setSorting] = useState<SortingState>([{ id: 'due', desc: false }]);
  const table = useReactTable({
    data: rows, columns, state: { sorting }, onSortingChange: setSorting, getRowId: (x) => x.t.id,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel()
  });

  // A wide table scrolls sideways inside its card: open money in and out stays as wide as the card and in view (sticky).
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number>();
  useEffect(() => {
    const el = frame.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The kit's DataTable, drawn on a card (data-table/index.tsx), with a row for open money in and out under its term.
  return (
    <Card ref={frame} className="min-h-0 flex-1 overflow-clip">
      <Table>
        <TableHeader className="bg-card sticky top-0 z-10">
          {table.getHeaderGroups().map((g) => (
            <TableRow key={g.id}>
              {g.headers.map((h) => <TableHead key={h.id}>{h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}</TableHead>)}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => {
            const x = row.original;
            const o = onSaveMoney && open.get(x.t.id);
            return (
              <Fragment key={row.id}>
                <TableRow data-state={o ? 'selected' : undefined}>
                  {row.getVisibleCells().map((c) => <TableCell key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</TableCell>)}
                </TableRow>
                {o && (
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={row.getVisibleCells().length} className="p-0">
                      <div className="sticky left-0 px-4 pt-2 pb-4" style={{ width }}>
                        <MoneyPanel term={x.t} base={base} today={today} currency={currency} adding={o.adding} readOnly={x.f.state === 'due'}
                          onSave={(money) => onSaveMoney(x.t, money)} onClose={() => toggle(x.t)} />
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

/** The row's actions: Renew… when due, and the "⋮" menu (renew, record interest, update rules, edit, delete). */
export function RowActions({ x, recording, onRenew, onEdit, onDelete, onRecord, onUpgrade, onSimulate, onMoney, compact }: {
  x: Row; recording: boolean; onRenew: (t: Term) => void; onEdit: (t: Term) => void; onDelete: (t: Term) => void;
  onRecord: (t: Term, p: Payment) => void; onUpgrade: (t: Term) => void; onSimulate?: (t: Term) => void; onMoney?: (t: Term, kind: Kind) => void;
  /** Menu only: the mobile card shows its own Renew button. */
  compact?: boolean;
}) {
  return (
        <div className="flex items-center justify-end gap-1">
          {x.f.state === 'due' && !compact && <Button size="sm" variant="outline" onClick={() => onRenew(x.t)}>Renew…</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label="Term actions" className={ROW_ACTIONS_TRIGGER} />}>
              <Icons.MoreVertical className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {x.f.state === 'due' && (
                <DropdownMenuItem onClick={() => onRenew(x.t)}>
                  <Icons.RefreshCw className="me-2 h-4 w-4" />Renew or close…
                </DropdownMenuItem>
              )}
              {x.toRecord && (
                <DropdownMenuItem disabled={recording} onClick={() => onRecord(x.t, x.toRecord!)}>
                  <Icons.Receipt className="me-2 h-4 w-4" />Record interest {x.toRecord.net.toLocaleString()} ({x.toRecord.date})
                </DropdownMenuItem>
              )}
              {x.f.state === 'running' && onSimulate && (
                <DropdownMenuItem onClick={() => onSimulate(x.t)}>
                  <Icons.Clock className="me-2 h-4 w-4" />What if I break this term…
                </DropdownMenuItem>
              )}
              {x.f.state !== 'due' && onMoney && (
                <>
                  <DropdownMenuItem onClick={() => onMoney(x.t, 'in')}>
                    <Icons.Plus className="me-2 h-4 w-4" />Add money
                  </DropdownMenuItem>
                  {x.f.state === 'running' && (
                    <DropdownMenuItem onClick={() => onMoney(x.t, 'out')}>
                      <Icons.Minus className="me-2 h-4 w-4" />Take money out
                    </DropdownMenuItem>
                  )}
                </>
              )}
              {x.upgrade && (
                <DropdownMenuItem onClick={() => onUpgrade(x.t)}>
                  <Icons.ArrowUp className="me-2 h-4 w-4" />Update rules to v{x.upgrade.to}…
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => onEdit(x.t)}>
                <Icons.Pencil className="me-2 h-4 w-4" />Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onDelete(x.t)}>
                <Icons.Trash className="me-2 h-4 w-4" />Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
  );
}
