// Top-ups: money added to a term during its period (child terms). Each earns interest from its own day, at its own
// rate or the term's, and matures with the term. Changes are saved together, after the figures before and after.
import {
  AmountDisplay, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label
} from '@wealthfolio/ui';
import { useState } from 'react';
import { figures, parseTopUp, principalOf, withoutTopUp, withTopUp, type Rules, type Term } from '../lib/engine.ts';
import { AmountInput } from './AmountInput.tsx';
import { DateField } from './DateField.tsx';

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function TopUpsDialog({ term, rules, today, currency, name, onSave, onClose }: {
  term: Term; rules: Rules; today: string; currency: string; name: string;
  onSave: (t: Term) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(term);
  const [amount, setAmount] = useState('');
  const [start, setStart] = useState(today > term.start ? today : '');
  const [rate, setRate] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const before = figures(term, today, rules);
  const after = figures(draft, today, rules);
  const changed = JSON.stringify(draft.topUps ?? []) !== JSON.stringify(term.topUps ?? []);
  const money = (x: number) => <AmountDisplay value={x} currency={currency} />;

  const add = () => {
    const r = parseTopUp(draft, { amount, start, rate }, newId());
    if (r.errors) return setErrors(r.errors);
    setDraft(withTopUp(draft, r.topUp));
    setErrors([]);
    setAmount('');
    setRate('');
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Top-ups</DialogTitle>
          <DialogDescription>
            {name}, from {term.start} to {before.due}. Money you added during the term earns interest from the day you added
            it and matures with the term. Record the money itself in Wealthfolio as usual.
          </DialogDescription>
        </DialogHeader>

        {draft.topUps?.length ? (
          <ul className="divide-y text-sm">
            {draft.topUps.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2 tabular-nums">
                <span>{u.start}</span>
                <span className="flex-1 text-end">{money(u.amount)}</span>
                <span className="text-muted-foreground w-24 text-end">{u.rate === undefined ? `${term.rate}% (term)` : `${u.rate}%`}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(withoutTopUp(draft, u.id))}>Remove</Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">No top-ups yet.</p>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label htmlFor="tu-amount">Amount</Label>
            <AmountInput id="tu-amount" value={amount} onChange={setAmount} placeholder="5,000" />
          </div>
          <div className="space-y-1">
            <Label>Added on</Label>
            <DateField label="Added on" value={start} onChange={setStart} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tu-rate">Rate %</Label>
            <Input id="tu-rate" inputMode="decimal" value={rate} placeholder={`${term.rate}`} onChange={(e) => setRate(e.target.value)} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={add}>Add top-up</Button>
          <span className="text-muted-foreground text-xs">Leave the rate blank to use the term’s.</span>
        </div>
        {errors.length > 0 && <div className="text-destructive space-y-1 text-sm">{errors.map((e) => <p key={e}>{e}</p>)}</div>}

        <div className="divide-y rounded-md border px-3 text-sm tabular-nums">
          <div className="text-muted-foreground flex gap-3 py-1.5 text-xs">
            <span className="flex-1" /><span className="w-28 text-end">Now</span><span className="w-28 text-end">With changes</span>
          </div>
          {([
            ['Principal', principalOf(term), principalOf(draft)],
            ['Earned so far', before.earnedNet, after.earnedNet],
            ['Interest at maturity', before.atMaturityNet, after.atMaturityNet]
          ] as const).map(([label, a, b]) => (
            <div key={label} className="flex gap-3 py-1.5">
              <span className="flex-1">{label}</span><span className="w-28 text-end">{money(a)}</span><span className="w-28 text-end font-medium">{money(b)}</span>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!changed} onClick={() => { onSave(draft); onClose(); }}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
