// "Renew or close" for a due term: renew principal and interest, renew the principal only, or close the term.
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label } from '@wealthfolio/ui';
import { useState } from 'react';
import type { Term } from '../lib/engine.ts';

export function RenewDialog({ term, paid, expected, currency, onClose, onDone, renewWith }: {
  term?: Term; paid?: number; expected: number; currency: string; onClose: () => void;
  onDone: (next: Term | undefined) => void; renewWith: (mode: 'all' | 'principal', rate: string, months: string, paid?: number) => Term;
}) {
  const [rate, setRate] = useState('');
  const [months, setMonths] = useState('');
  const open = Boolean(term);
  const r = rate === '' ? String(term?.rate ?? '') : rate;
  const m = months === '' ? String(term?.months ?? '') : months;
  const close = () => { setRate(''); setMonths(''); onClose(); };
  const finish = (next: Term | undefined) => { onDone(next); close(); };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Renew or close</DialogTitle>
          <DialogDescription>
            {paid !== undefined
              ? `The bank paid ${paid.toLocaleString()} ${currency} (expected ${expected.toLocaleString()}).`
              : `No interest recorded yet; expected ${expected.toLocaleString()} ${currency}.`}{' '}
            The next term starts on the due date.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="rn-rate">New rate %</Label>
            <Input id="rn-rate" type="number" step="0.01" min="0" value={r} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rn-months">Months</Label>
            <Input id="rn-months" type="number" step="1" min="1" value={m} onChange={(e) => setMonths(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => finish(undefined)}>Close the term</Button>
          <Button variant="outline" onClick={() => finish(renewWith('principal', r, m, paid))}>Renew principal</Button>
          <Button onClick={() => finish(renewWith('all', r, m, paid))}>Renew with interest</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
