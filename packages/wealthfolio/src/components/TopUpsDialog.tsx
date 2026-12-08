// Top-ups: money added to a term during its period (child terms). Each earns interest from its own day, at its own
// rate or the term's, and matures with the term. Changes are saved together. The impact preview shows what they do to
// the term's interest, including a top-up still being typed.
import {
  AmountDisplay, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label
} from '@wealthfolio/ui';
import { useState } from 'react';
import { figures, parseChild, withoutChild, withChild, type Rules, type Term } from '../lib/engine.ts';
import { impactOfChange } from '../lib/impact.ts';
import { AmountInput } from './AmountInput.tsx';
import { DateField } from './DateField.tsx';
import { ImpactChart, ImpactFigure, ImpactFigures } from './ImpactChart.tsx';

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
  const changed = JSON.stringify(draft.children ?? []) !== JSON.stringify(term.children ?? []);
  // The top-up being typed, when it is valid: previewed with the others before it is added.
  const typed = amount ? parseChild(draft, { amount, start, rate }, 'typed').child : undefined;
  const preview = typed ? withChild(draft, typed) : draft;
  const saved = new Set((term.children ?? []).map((u) => JSON.stringify(u)));
  const kept = new Set((preview.children ?? []).map((u) => JSON.stringify(u)));
  const touched = [...(preview.children ?? []).filter((u) => !saved.has(JSON.stringify(u))), ...(term.children ?? []).filter((u) => !kept.has(JSON.stringify(u)))];
  const impact = touched.length ? impactOfChange(term, preview, rules, touched.map((u) => u.start).sort()[0]) : undefined;
  const money = (x: number) => <AmountDisplay value={x} currency={currency} />;

  const add = () => {
    const r = parseChild(draft, { amount, start, rate }, newId());
    if (r.errors) return setErrors(r.errors);
    setDraft(withChild(draft, r.child));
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

        {draft.children?.length ? (
          <ul className="divide-y text-sm">
            {draft.children.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2 tabular-nums">
                <span>{u.start}</span>
                <span className="flex-1 text-end">{money(u.amount)}</span>
                <span className="text-muted-foreground w-24 text-end">{u.rate === undefined ? `${term.rate}% (term)` : `${u.rate}%`}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(withoutChild(draft, u.id))}>Remove</Button>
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

        {impact ? (
          <div className="space-y-3 rounded-md border p-3">
            <ImpactFigures>
              <ImpactFigure label="Interest at maturity now" value={impact.before} currency={currency} />
              <ImpactFigure label={typed ? 'With this top-up' : 'With your changes'} value={impact.after} currency={currency} />
              <ImpactFigure label={impact.change >= 0 ? 'Extra interest' : 'Interest lost'} value={impact.change} currency={currency} tone={impact.change >= 0 ? 'gain' : 'loss'} />
            </ImpactFigures>
            <ImpactChart impact={impact} today={today} tone={impact.change >= 0 ? 'gain' : 'loss'} afterLabel={typed ? 'With this top-up' : 'With your changes'} />
            <p className="text-muted-foreground text-xs">Interest earned after tax, from the term’s start to its maturity. Nothing is saved until you press Save.</p>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Type an amount and a date to see what a top-up adds by maturity.</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!changed} onClick={() => { onSave(draft); onClose(); }}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
