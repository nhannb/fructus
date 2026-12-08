// One account's terms on a phone: a card per term instead of the table (as Wealthfolio's Holdings page does on mobile),
// due date first.
import { AmountDisplay, Badge, Button } from '@wealthfolio/ui';
import { useMemo } from 'react';
import type { Paid } from '../lib/matching.ts';
import { principalOf, type Payment, type Rules, type Term } from '../lib/engine.ts';
import type { FieldDef } from '../lib/settings.ts';
import { RowActions } from './AccountTable.tsx';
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
  onTopUps?: (t: Term) => void;
}

export function TermCards({ terms, currency, today, base, matched, lateAfterDays, ownTemplates, recordInterest, recording, fields, templateName, ...on }: Props) {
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
              {x.t.children?.length ? <span className="text-muted-foreground text-xs">incl. {x.t.children.length} top-up{x.t.children.length > 1 ? 's' : ''}</span> : null}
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
            <RowActions x={x} recording={recording} compact {...on} />
          </div>
          {x.f.state === 'due' && (
            <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => on.onRenew(x.t)}>Renew or close…</Button>
          )}
        </li>
      ))}
    </ul>
  );
}
