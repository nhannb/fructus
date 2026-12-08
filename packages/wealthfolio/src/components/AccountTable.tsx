// One account's terms, as Wealthfolio's own tables draw them (the Holdings page's "Assets and liabilities" table, 3.13):
// the kit's DataTable with sortable column headers, numbers aligned to the end with details stacked under them in
// small muted text, and the row's actions in a "⋮" menu that shows on hover.
import type { ColumnDef } from '@tanstack/react-table';
import {
  AmountDisplay, Badge, Button, DataTable, DataTableColumnHeader, DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, Icons
} from '@wealthfolio/ui';
import { useMemo } from 'react';
import type { Paid } from '../lib/matching.ts';
import { principalOf, type Payment, type Rules, type Term } from '../lib/engine.ts';
import type { FieldDef } from '../lib/settings.ts';
import type { Template } from '../lib/templates.ts';
import { rowOf, STATUS, statusLabel, type Row } from './rows.ts';

// The host's own row-actions trigger (holdings-table-styles.ts): shown on row hover or focus, always on touch screens.
const ROW_ACTIONS_TRIGGER =
  'in-[tr:hover]:opacity-100 in-[tr:focus-within]:opacity-100 aria-expanded:opacity-100 opacity-0 transition-opacity focus-visible:opacity-100 [@media(hover:none)]:opacity-100';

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
  /** Opens the term's top-ups; the menu item shows only when given. */
  onTopUps?: (t: Term) => void;
  fields: FieldDef[];
  templateName: (t: Term) => string;
}

const sub = 'text-muted-foreground text-xs';
const num = 'flex flex-col items-end tabular-nums';

export function AccountTable({ terms, currency, today, base, matched, lateAfterDays, ownTemplates, recordInterest, recording, onRenew, onEdit, onDelete, onRecord, onUpgrade, onSimulate, onTopUps, fields, templateName }: Props) {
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
        <div className="flex flex-col">
          <span className="text-sm font-semibold">
            {shown[0] ? x.t.fields?.[shown[0].id] || <span className="text-muted-foreground font-normal">—</span> : templateName(x.t)}
          </span>
          {shown[0] && <span className={`${sub} max-w-56 truncate`} title={templateName(x.t)}>{templateName(x.t)}</span>}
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
          {x.t.children?.length ? <span className={sub}>incl. {x.t.children.length} top-up{x.t.children.length > 1 ? 's' : ''}</span> : null}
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
        <RowActions x={x} recording={recording} onRenew={onRenew} onEdit={onEdit} onDelete={onDelete} onRecord={onRecord} onUpgrade={onUpgrade} onSimulate={onSimulate} onTopUps={onTopUps} />
      )
    }
  ], [currency, recording, onRenew, onEdit, onDelete, onRecord, onUpgrade, onSimulate, onTopUps, shown, templateName]);

  // No storageKey: the add-on's sandbox has an opaque origin, so the sort is not kept between visits.
  return <DataTable data={rows} columns={columns} defaultSorting={[{ id: 'due', desc: false }]} />;
}

/** The row's actions: Renew… when due, and the "⋮" menu (renew, record interest, update rules, edit, delete). */
export function RowActions({ x, recording, onRenew, onEdit, onDelete, onRecord, onUpgrade, onSimulate, onTopUps, compact }: {
  x: Row; recording: boolean; onRenew: (t: Term) => void; onEdit: (t: Term) => void; onDelete: (t: Term) => void;
  onRecord: (t: Term, p: Payment) => void; onUpgrade: (t: Term) => void; onSimulate?: (t: Term) => void; onTopUps?: (t: Term) => void;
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
                  <Icons.Clock className="me-2 h-4 w-4" />What if I withdraw early…
                </DropdownMenuItem>
              )}
              {x.f.state !== 'due' && onTopUps && (
                <DropdownMenuItem onClick={() => onTopUps(x.t)}>
                  <Icons.Plus className="me-2 h-4 w-4" />{x.t.children?.length ? `Top-ups (${x.t.children.length})…` : 'Add money…'}
                </DropdownMenuItem>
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
