import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label } from '@wealthfolio/ui';
import { useEffect, useState } from 'react';
import { describe } from '../lib/describe.ts';
import { fieldValues, parseTerm, childrenOutside, moneyProblem, withdrawalsOutside, type Rules, type Term } from '../lib/engine.ts';
import { checkField, CUSTOM, rulesFor, templateList, type FieldDef, type Settings } from '../lib/settings.ts';
import { templateOf, type Template } from '../lib/templates.ts';
import type { Account } from '../hooks/useDeposits.ts';
import { RulesFields, Select } from './RulesFields.tsx';
import { AmountInput } from './AmountInput.tsx';
import { DateField } from './DateField.tsx';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  settings: Settings;
  terms: Term[];
  /** The term to edit; none to add one. */
  term?: Term;
  today: string;
  onSave: (t: Term) => void;
}

export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const label = (t: Template) => `${t.name}${t.builtIn ? '' : ' (yours)'}`;

export function TermDialog({ open, onOpenChange, accounts, settings, terms, term, today, onSave }: Props) {
  const list = templateList(settings, terms);
  const blank = () => {
    const tpl = templateOf(settings.defaultTemplate, settings.ownTemplates);
    return { accountId: accounts[0]?.id ?? '', amount: '', rate: '', start: today, months: String(tpl.terms[0] ?? 12), templateId: tpl.id };
  };
  const [f, setF] = useState(blank);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [rules, setRules] = useState<Rules>(templateOf(settings.defaultTemplate, settings.ownTemplates).rules);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setErrors([]);
    if (term) {
      setF({ accountId: term.accountId, amount: String(term.amount), rate: String(term.rate), start: term.start, months: String(term.months), templateId: term.templateId ?? settings.defaultTemplate });
      setFields({ ...(term.fields ?? {}) });
      setRules(rulesFor(term, settings));
    } else {
      setF(blank());
      setFields({});
      setRules(templateOf(settings.defaultTemplate, settings.ownTemplates).rules);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, term?.id]);

  const set = (k: 'amount' | 'rate' | 'start' | 'months') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const custom = f.templateId === CUSTOM;
  const tpl = custom ? undefined : templateOf(f.templateId, settings.ownTemplates);

  const pickTemplate = (templateId: string) => {
    if (templateId === CUSTOM) {
      // Custom starts from the rules in use, to change from there.
      setF({ ...f, templateId });
      return;
    }
    const t = templateOf(templateId, settings.ownTemplates);
    setRules(t.rules);
    setF({ ...f, templateId, months: term || f.months !== String(tpl?.terms[0] ?? '') ? f.months : String(t.terms[0] ?? f.months) });
  };

  const save = () => {
    const fieldErrors = settings.fields.map((d) => checkField(d, fields[d.id] ?? '')).filter((x): x is string => Boolean(x));
    const r = parseTerm({ ...f, rules: custom ? rules : undefined, fields: keep(fields, settings.fields, term) },
      accounts.map((a) => a.id), term?.id ?? newId(), term?.history ?? []);
    // Money in and out stays with the term; it must still fit it after the dates or the amount change.
    const next = r.term && {
      ...r.term, ...(term?.children?.length ? { children: term.children } : {}), ...(term?.withdrawals?.length ? { withdrawals: term.withdrawals } : {})
    };
    const where = '(open the term\'s row to change its money in and out)';
    const outside = next ? [
      ...childrenOutside(next).map((u) => `A top-up on ${u.start} is outside the term: remove it first ${where}.`),
      ...withdrawalsOutside(next).map((w) => `A withdrawal on ${w.date} is outside the term: remove it first ${where}.`)
    ] : [];
    if (next && !outside.length && moneyProblem(next)) outside.push(`The withdrawals take out more than the term holds on their day: lower them first ${where}.`);
    const all = [...(r.errors ?? []), ...fieldErrors, ...outside];
    if (all.length || !next) return setErrors(all);
    onSave(next);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{term ? 'Edit term' : 'Add a term'}</DialogTitle>
          <DialogDescription>A deposit held on one of your cash accounts. Its amount must fit in the account’s balance.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label htmlFor="td-account">Account</Label>
            <Select id="td-account" value={f.accountId} options={accounts.map((a) => [a.id, `${a.name} (${a.currency})`] as [string, string])}
              onChange={(accountId) => setF({ ...f, accountId })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="td-amount">Amount</Label>
            <AmountInput id="td-amount" value={f.amount} onChange={(amount) => setF({ ...f, amount })} placeholder="10,000" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="td-rate">Rate % a year</Label>
            <Input id="td-rate" type="number" step="0.01" min="0" value={f.rate} onChange={set('rate')} placeholder="5.5" />
          </div>
          <div className="space-y-1">
            <Label>Start</Label>
            <DateField label="Start" value={f.start} onChange={(start) => setF({ ...f, start })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="td-months">Term (months)</Label>
            <Input id="td-months" type="number" min="1" step="1" list="td-month-list" value={f.months} onChange={set('months')} />
            <datalist id="td-month-list">{(tpl?.terms ?? []).map((m) => <option key={m} value={m} />)}</datalist>
          </div>
          <div className="col-span-2 space-y-1">
            <Label htmlFor="td-template">Interest rules</Label>
            <Select id="td-template" value={f.templateId}
              options={[...list.map((t) => [t.id, label(t)] as [string, string]), [CUSTOM, 'Custom: rules for this term only']]}
              onChange={pickTemplate} />
            <p className="text-muted-foreground text-xs">{custom ? 'Set the rules below.' : `${describe(tpl!.rules)} ${tpl!.note}`}</p>
          </div>
        </div>
        {custom && <RulesFields idPrefix="td-rules" value={rules} onChange={setRules} />}
        {settings.fields.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {settings.fields.map((d) => (
              <FieldInput key={d.id} def={d} value={fields[d.id] ?? ''} suggestions={fieldValues(terms, d.id)}
                onChange={(v) => setFields({ ...fields, [d.id]: v })} />
            ))}
          </div>
        )}
        {errors.length > 0 && <p className="text-destructive text-sm">{errors.join(' ')}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>{term ? 'Save' : 'Add term'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The fields to store: the ones defined now, plus values of deleted fields the term already had (kept, not shown). */
export function keep(values: Record<string, string>, defs: FieldDef[], term?: Term): Record<string, string> {
  const out: Record<string, string> = { ...(term?.fields ?? {}) };
  for (const d of defs) out[d.id] = values[d.id] ?? '';
  return out;
}

export function FieldInput({ def, value, suggestions, onChange }: { def: FieldDef; value: string; suggestions: string[]; onChange: (v: string) => void }) {
  const id = `td-f-${def.id}`;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{def.label}</Label>
      {def.type === 'choice' ? (
        <Select id={id} value={value} options={[['', '—'] as [string, string], ...(def.options ?? []).map((o) => [o, o] as [string, string])]} onChange={onChange} />
      ) : def.type === 'date' ? (
        <DateField label={def.label} value={value} onChange={onChange} />
      ) : (
        <>
          <Input id={id} inputMode={def.type === 'number' ? 'decimal' : undefined} list={def.type === 'text' ? `${id}-list` : undefined}
            value={value} placeholder="Optional" maxLength={120} onChange={(e) => onChange(e.target.value)} />
          {def.type === 'text' && <datalist id={`${id}-list`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
        </>
      )}
    </div>
  );
}
