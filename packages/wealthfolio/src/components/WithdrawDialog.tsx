// "What if I withdraw early?": the engine's withdrawal simulation (withdrawal.ts) for one term. Nothing is recorded.
import {
  AmountDisplay, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Label
} from '@wealthfolio/ui';
import { simulateWithdrawal, type WithdrawalSimulation } from '@fructus/engine';
import { useState, type ReactNode } from 'react';
import { principalOf, toDeposit, type Rules, type Term } from '../lib/engine.ts';
import { AmountInput } from './AmountInput.tsx';
import { DateField } from './DateField.tsx';

/** What withdrawing early would mean, on a day and for an amount: a simulation, nothing is recorded. */
export function WithdrawDialog({ term, rules, today, currency, name, onClose }: {
  term: Term; rules: Rules; today: string; currency: string; name: string; onClose: () => void;
}) {
  const [date, setDate] = useState(today < term.start ? term.start : today);
  const [amount, setAmount] = useState(String(principalOf(term)));
  let sim: WithdrawalSimulation | undefined;
  let error = '';
  try {
    sim = simulateWithdrawal(toDeposit(term, currency), rules, { date, amount: amount || '0' });
  } catch (e) {
    error = (e as Error).message;
  }
  const money = (x: { toNumber(): number }) => <AmountDisplay value={x.toNumber()} currency={currency} />;
  const line = (label: string, value: ReactNode, strong = false) => (
    <div className={`flex justify-between gap-4 py-1.5 text-sm tabular-nums ${strong ? 'font-semibold' : ''}`}><span>{label}</span><span>{value}</span></div>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>What if I withdraw early?</DialogTitle>
          <DialogDescription>{name}, {principalOf(term).toLocaleString()} {currency} from {term.start}. A simulation by the term’s rules: nothing is recorded or moved.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>On</Label>
            <DateField label="Withdraw on" value={date} onChange={(d) => d && setDate(d)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="wd-amount">Amount</Label>
            <AmountInput id="wd-amount" value={amount} onChange={setAmount} />
          </div>
        </div>
        {error && <p className="text-destructive text-sm">{error}</p>}
        {sim && (
          <div className="space-y-3">
            {!sim.allowed && (
              <div className="text-destructive space-y-1 text-sm">{sim.refusals.map((r) => <p key={r}>{r}</p>)}</div>
            )}
            <div className="divide-y">
              {line('Interest if held to maturity', money(sim.expectedInterest))}
              {line('Interest earned so far', money(sim.interestToDate))}
              {line('Interest the withdrawal pays', money(sim.recalculatedInterest), true)}
              {line('Interest reduction (against maturity)', money(sim.interestReduction))}
              {sim.penalties.map((p) => (
                <div key={p.label + p.basis} className="py-1.5 text-sm">
                  <div className="flex justify-between gap-4 tabular-nums"><span>{p.label}</span>{money(p.amount)}</div>
                  <div className="text-muted-foreground text-xs">{p.explanation}</div>
                </div>
              ))}
              {line('Cost against holding to maturity', money(sim.financialImpact), true)}
              {line('Cost against what was earned', money(sim.costNow))}
              {line(sim.availableOn > sim.date ? `You would get, on ${sim.availableOn}` : 'You would get', money(sim.proceeds), true)}
            </div>
            {sim.warnings.map((w) => <p key={w} className="text-muted-foreground text-xs">{w}</p>)}
            <details className="text-muted-foreground text-xs">
              <summary className="cursor-pointer">How this was worked out</summary>
              <ul className="mt-1 list-disc space-y-0.5 ps-4">{sim.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
            </details>
          </div>
        )}
        <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
