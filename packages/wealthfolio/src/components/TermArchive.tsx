// Archive: closed terms by the year they were closed, newest first. Each is titled by its bank (the first column
// field) and shows every period it ran, the closed one last, what each earned, and the rules wherever they changed.
// Reopen is at hand; deleting for good is in the card's menu, behind a confirmation.
import {
  AmountDisplay, Button, Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Icons
} from '@wealthfolio/ui';
import { useState } from 'react';
import { archiveGroups, periodsOf, totalInterest, type ArchivedPeriod } from '../lib/archive.ts';
import { describe } from '../lib/describe.ts';
import type { Term } from '../lib/engine.ts';
import { ruleRefOf, rulesFor, type Settings } from '../lib/settings.ts';
import type { Account } from '../hooks/useDeposits.ts';

export function TermArchive({ terms, accounts, settings, nameOf, onReopen, onDelete }: {
  terms: Term[]; accounts: Map<string, Account>; settings: Settings; nameOf: (t: Term) => string;
  onReopen: (t: Term) => void; onDelete: (t: Term) => void;
}) {
  const [deleting, setDeleting] = useState<Term>();
  if (!terms.length) return <Card><CardContent className="text-muted-foreground p-6 text-sm">No closed terms yet.</CardContent></Card>;
  const bankField = settings.fields.find((f) => f.column);
  return (
    <div className="space-y-6">
      <p className="text-muted-foreground text-sm">Closed terms, with every period they ran. They are left out of every active figure.</p>
      {archiveGroups(terms).map((g) => (
        <section key={g.year} className="space-y-3">
          <h3 className="text-muted-foreground text-sm font-semibold">Closed in {g.year} · {g.terms.length}</h3>
          {g.terms.map((t) => {
            const currency = accounts.get(t.accountId)?.currency ?? 'XXX';
            const periods = periodsOf(t, rulesFor(t, settings), ruleRefOf(t, settings));
            const total = totalInterest(periods);
            const bank = bankField && t.fields?.[bankField.id]?.trim();
            return (
              <Card key={t.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base">{bank || nameOf(t)}</CardTitle>
                    <p className="text-muted-foreground text-sm">
                      {bank ? `${nameOf(t)} · ` : ''}{accounts.get(t.accountId)?.name ?? 'Account not found'} · closed {t.closedAt}
                    </p>
                  </div>
                  <div className="flex flex-col items-end">
                    <AmountDisplay value={total.amount} currency={currency} className="font-semibold" />
                    <span className="text-muted-foreground text-xs">
                      interest over {periods.length} period{periods.length === 1 ? '' : 's'}
                      {total.unrecorded ? ` · ${total.unrecorded} not recorded` : ''}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ol className="space-y-3 border-s-2 ps-3">
                    {periods.map((p, i) => <PeriodItem key={`${p.start}:${i}`} p={p} n={i + 1} currency={currency} />)}
                  </ol>
                  <div className="flex justify-end gap-1">
                    <Button variant="outline" size="sm" onClick={() => onReopen(t)}>Reopen</Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label="More actions" />}>
                        <Icons.MoreVertical className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleting(t)}>
                          <Icons.Trash className="me-2 h-4 w-4" />Delete permanently…
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      ))}
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this closed term for good?</DialogTitle>
            <DialogDescription>
              Its record and every period it ran are removed from the add-on, and cannot be brought back. Wealthfolio accounts and
              activities are not touched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { onDelete(deleting!); setDeleting(undefined); }}>Delete permanently</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PeriodItem({ p, n, currency }: { p: ArchivedPeriod; n: number; currency: string }) {
  const amount = p.interest === null ? null : <AmountDisplay value={p.interest} currency={currency} />;
  const what = p.closed
    ? p.basis === 'unknown' ? <>No closing interest was recorded.</>
      : <>Closing interest {amount}, {p.basis === 'actual' ? 'paid' : 'projected (no payment was matched)'}.</>
    : p.basis === 'actual' && p.rolledOver ? <>Interest {amount}, paid, went into the next period’s principal.</>
    : p.basis === 'estimated' ? <>Interest {amount}, projected (no payment was matched), went into the next period’s principal.</>
    : p.basis === 'paid-out' ? <>Interest {amount}, paid out; only the principal was renewed.</>
    : p.basis === 'actual' ? <>Interest {amount}, paid.</>
    : <>No interest amount was recorded.</>;
  return (
    <li className="text-sm">
      <div>
        <span className="font-medium">Period {n}{p.closed ? ' · closed' : ''}</span>
        <span className="text-muted-foreground"> · {p.start} · {p.months} months · {p.rate}% · principal </span>
        <AmountDisplay value={p.amount} currency={currency} />
      </div>
      <p className="text-muted-foreground text-xs">{what}</p>
      {p.showRules && (
        <p className="text-muted-foreground text-xs">
          {n === 1 ? 'Rules' : 'Rules changed'}{p.rule ? ` (${p.rule.id} v${p.rule.version})` : ''}: {describe(p.rules!)}
        </p>
      )}
    </li>
  );
}
