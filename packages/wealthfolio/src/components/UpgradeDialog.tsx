// Moving a term to its template's newer rule version: the figures under both versions, side by side, before the change.
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@wealthfolio/ui';
import { principalOf, type Term } from '../lib/engine.ts';
import { compareRules } from '../lib/compare.ts';
import { newerRule, upgradeRule } from '../lib/settings.ts';
import type { Template } from '../lib/templates.ts';

/** Moving a term to its template's newer rule version: what changes, side by side, and only on Update. */
export function UpgradeDialog({ term, own, today, currency, name, onClose, onConfirm }: {
  term: Term; own: Template[]; today: string; currency: string; name: string; onClose: () => void; onConfirm: () => void;
}) {
  const v = newerRule(term, own);
  const next = upgradeRule(term, own);
  const rows = v && term.snapshot && next.snapshot ? compareRules(term, term.snapshot.rules, next.snapshot.rules, today, currency) : [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Update this term’s rules to v{v?.to}?</DialogTitle>
          <DialogDescription>
            {name}, {principalOf(term).toLocaleString()} from {term.start}. It was made with v{v?.from} of the template’s rules and keeps them until you
            update. Update only if your contract follows the new version.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground text-xs"><th className="py-1 text-start font-normal"></th>
              <th className="py-1 text-start font-normal">v{v?.from} (now)</th><th className="py-1 text-start font-normal">v{v?.to}</th></tr></thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.label} className={r.changed ? 'font-semibold' : 'text-muted-foreground'}>
                  <td className="py-1.5 pe-3 align-top">{r.label}</td><td className="py-1.5 pe-3 align-top">{r.before}</td><td className="py-1.5 align-top">{r.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-muted-foreground text-xs">Amounts in {currency}. Changes are in bold. Interest already recorded stays as it is.</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep v{v?.from}</Button>
          <Button onClick={onConfirm}>Update to v{v?.to}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
