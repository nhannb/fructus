// One account's terms on a phone: a card per term instead of the table (as Wealthfolio's Holdings page does on mobile),
// due date first.
import { AmountDisplay, Badge, Button } from '@wealthfolio/ui';
import { useMemo, useState } from 'react';
import type { Paid } from '../lib/matching.ts';
import { principalOf, type Payment, type Rules, type Term } from '../lib/engine.ts';
import type { FieldDef } from '../lib/settings.ts';
import { hasMoney, moneyNote, RowActions, type Open } from './AccountTable.tsx';
import { MoneyPanel, type Kind, type Money } from './MoneyPanel.tsx';
import type { Template } from '../lib/templates.ts';
import { rowOf, STATUS, statusLabel } from './rows.ts';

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
  fields: FieldDef[];
  templateName: (t: Term) => string;
  onRenew: (t: Term) => void;
  onEdit: (t: Term) => void;
  onDelete: (t: Term) => void;
  onRecord: (t: Term, p: Payment) => void;
  onUpgrade: (t: Term) => void;
  onSimulate?: (t: Term) => void;
  onSaveMoney?: (t: Term, money: Money) => void;
}

export function TermCards({ terms, currency, today, base, matched, lateAfterDays, ownTemplates, recordInterest, recording, fields, templateName, onSaveMoney, ...on }: Props) {
  const [open, setOpen] = useState<Open>(new Map());
  // Opened from the menu: starts with a blank row of that kind (an open one stays as it is).
  const toggle = (t: Term, adding?: Kind) => setOpen((o) => {
    const n = new Map(o);
    if (n.has(t.id)) { if (!adding) n.delete(t.id); } else n.set(t.id, { adding });
    return n;
  });
  const onMoney = onSaveMoney ? (t: Term, kind: Kind) => toggle(t, kind) : undefined;
  const rows = useMemo(() => terms.map((t) => rowOf(t, { today, base, matched, lateAfterDays, recordInterest, ownTemplates }))
    .sort((a, b) => a.f.due.localeCompare(b.f.due)), [terms, today, base, matched, lateAfterDays, recordInterest, ownTemplates]);
  const first = fields.find((f) => f.column);
  return (
    <ul className="space-y-2">
      {rows.map((x) => (
        <li key={x.t.id} className="rounded-lg border p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{(first && x.t.fields?.[first.id]) || templateName(x.t)}</div>
              <div className="text-muted-foreground truncate text-xs">{first && x.t.fields?.[first.id] ? templateName(x.t) : `${x.t.rate}%`}</div>
            </div>
            <div className="flex flex-col items-end tabular-nums">
              <AmountDisplay value={principalOf(x.t)} currency={currency} className="text-sm font-semibold" />
              {moneyNote(x.t) ? (
                <button type="button" className="text-muted-foreground text-xs underline" onClick={() => toggle(x.t)}>{moneyNote(x.t)}</button>
              ) : null}
              <span className="text-muted-foreground text-xs">{x.t.rate}%{x.r.compounding !== 'simple' ? ` · APY ${x.f.apy.toFixed(2)}%` : ''}</span>
            </div>
          </div>
          <div className="mt-2 flex items-start justify-between gap-3">
            <span className="text-sm whitespace-nowrap tabular-nums">Due {x.f.due}</span>
            <div className="flex shrink-0 flex-col items-end tabular-nums">
              <span className="text-muted-foreground text-xs">at maturity</span>
              <AmountDisplay value={x.f.atMaturityNet} currency={currency} className="text-sm" />
            </div>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Badge variant={STATUS[x.st].variant} className="font-normal">{statusLabel(x)}</Badge>
              {x.f.state === 'running' && <span className="text-muted-foreground truncate text-xs">{x.f.daysLeft} days left</span>}
            </div>
            <RowActions x={x} recording={recording} compact onMoney={onMoney} {...on} />
          </div>
          {x.f.state === 'due' && (
            <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => on.onRenew(x.t)}>Renew or close…</Button>
          )}
          {onSaveMoney && hasMoney(x) && open.get(x.t.id) && (
            <div className="mt-3 border-t pt-2">
              <MoneyPanel term={x.t} base={base} today={today} currency={currency} adding={open.get(x.t.id)!.adding} readOnly={x.f.state === 'due'}
                onSave={(money) => onSaveMoney(x.t, money)} onClose={() => toggle(x.t)} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
