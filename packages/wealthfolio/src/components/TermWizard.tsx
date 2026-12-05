// Adding a term, in three steps: the product (a template, or rules of its own), the deposit (with what it will pay,
// live), and a review with your own fields. Editing a term stays a single form (TermDialog).
import {
  AmountDisplay, Badge, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Icons, Input, Label,
  Progress
} from '@wealthfolio/ui';
import { useEffect, useMemo, useState } from 'react';
import { COMPOUNDING, describe, describeEarly, PAYOUT } from '../lib/describe.ts';
import { calculation, fieldValues, parseTerm, type Rules, type Term } from '../lib/engine.ts';
import { checkField, CUSTOM, templateList, type Settings } from '../lib/settings.ts';
import { COUNTRIES, templateOf } from '../lib/templates.ts';
import type { Account } from '../hooks/useDeposits.ts';
import { AmountInput } from './AmountInput.tsx';
import { DateField } from './DateField.tsx';
import { RulesFields, Select } from './RulesFields.tsx';
import { FieldInput, keep, newId } from './TermDialog.tsx';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  settings: Settings;
  terms: Term[];
  today: string;
  onSave: (t: Term) => void;
}

const STEPS = ['Choose a product', 'Deposit details', 'Review and save'] as const;

/** Which step a parseTerm message belongs to. */
const stepOf = (msg: string) => (msg.startsWith('Pick a template') ? 0 : 1);

/** "Simple interest · At maturity · 20.315% tax" */
const rulesLine = (r: Rules) => [
  r.compounding === 'simple' ? 'Simple interest' : `${COMPOUNDING[r.compounding]} compounding`,
  r.payout === 'maturity' ? 'At maturity' : `Paid ${PAYOUT[r.payout].toLowerCase()}`,
  ...(r.taxPct ? [`${r.taxPct}% tax`] : []),
  ...(r.access?.early === 'not-allowed' ? ['Locked until maturity'] : [])
].join(' · ');

export function TermWizard({ open, onOpenChange, accounts, settings, terms, today, onSave }: Props) {
  const list = useMemo(() => {
    const all = templateList(settings, terms);
    const first = all.find((t) => t.id === settings.defaultTemplate);
    return first ? [first, ...all.filter((t) => t !== first)] : all;
  }, [settings, terms]);
  const blank = () => {
    const tpl = templateOf(settings.defaultTemplate, settings.ownTemplates);
    return { accountId: accounts[0]?.id ?? '', amount: '', rate: '', start: today, months: String(tpl.terms[0] ?? 12), templateId: tpl.id };
  };
  const [step, setStep] = useState(0);
  const [f, setF] = useState(blank);
  const [rules, setRules] = useState<Rules>(templateOf(settings.defaultTemplate, settings.ownTemplates).rules);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setF(blank());
    setRules(templateOf(settings.defaultTemplate, settings.ownTemplates).rules);
    setFields({});
    setQuery('');
    setShown([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const custom = f.templateId === CUSTOM;
  const tpl = custom ? undefined : templateOf(f.templateId, settings.ownTemplates);
  const effective = custom ? rules : tpl!.rules;
  const account = accounts.find((a) => a.id === f.accountId);

  const pick = (templateId: string) => {
    if (templateId === CUSTOM) {
      // Rules of its own start from the product picked so far.
      setRules(effective);
      setF({ ...f, templateId });
      return;
    }
    const t = templateOf(templateId, settings.ownTemplates);
    setRules(t.rules);
    setF({ ...f, templateId, months: String(t.terms[0] ?? f.months) });
  };

  const parsed = parseTerm({ ...f, rules: custom ? rules : undefined, fields: keep(fields, settings.fields) }, accounts.map((a) => a.id), 'draft');
  const stepErrors = (s: number) => (parsed.errors ?? []).filter((e) => stepOf(e) === s);
  const fieldErrors = settings.fields.map((d) => checkField(d, fields[d.id] ?? '')).filter((x): x is string => Boolean(x));
  const result = parsed.term && account ? calculation({ ...parsed.term, rules: undefined }, today, effective, account.currency) : undefined;
  const [tried, setTried] = useState(false);
  const next = () => {
    setTried(true);
    if (stepErrors(step).length) return;
    setTried(false);
    setStep(step + 1);
  };
  const save = () => {
    setTried(true);
    if (parsed.errors || fieldErrors.length || !parsed.term) return;
    onSave({ ...parsed.term, id: newId() });
    onOpenChange(false);
  };

  const q = query.trim().toLowerCase();
  const visible = list.filter((t) => !q || [t.name, t.localName, t.country && COUNTRIES[t.country], ...(t.keywords ?? []), rulesLine(t.rules)]
    .some((x) => x?.toLowerCase().includes(q)));
  const errorsHere = tried ? (step === 2 ? [...(parsed.errors ?? []), ...fieldErrors] : stepErrors(step)) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add a term deposit</DialogTitle>
          <DialogDescription>Step {step + 1} of {STEPS.length} · {STEPS[step]}</DialogDescription>
        </DialogHeader>
        <Progress value={((step + 1) / STEPS.length) * 100} className="h-1" aria-label={`Step ${step + 1} of ${STEPS.length}`} />

        {step === 0 && (
          <div className="space-y-3">
            <h3 className="text-base font-medium">Which product is it?</h3>
            {list.length > 6 && (
              <Input aria-label="Search products" placeholder="Search: bank product, country, FD…" value={query} onChange={(e) => setQuery(e.target.value)} />
            )}
            <div className="space-y-2" role="radiogroup" aria-label="Product">
              {visible.map((t) => (
                <Choice key={t.id} selected={f.templateId === t.id} onSelect={() => pick(t.id)}
                  icon={<Icons.Calendar className="size-5" />} title={t.name}
                  badge={t.id === settings.defaultTemplate ? 'Your default' : t.builtIn ? undefined : 'Yours'}
                  line={`${t.country ? `${COUNTRIES[t.country]} · ` : ''}${rulesLine(t.rules)}`}
                  more={shown.includes(t.id) ? `${describe(t.rules)} ${t.note}` : undefined}
                  onMore={() => setShown(shown.includes(t.id) ? shown.filter((x) => x !== t.id) : [...shown, t.id])} />
              ))}
              {!visible.length && <p className="text-muted-foreground py-4 text-center text-sm">No product matches. Add more in Settings → Templates.</p>}
              <Choice selected={custom} onSelect={() => pick(CUSTOM)} icon={<Icons.Pencil className="size-5" />}
                title="Rules of its own" line="For a term whose bank pays differently from every template." />
            </div>
            {custom && <div className="rounded-md border p-3"><RulesFields idPrefix="tw-rules" value={rules} onChange={setRules} /></div>}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-base font-medium">How much, at what rate, for how long?</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="tw-account">Account it sits on</Label>
                <Select id="tw-account" value={f.accountId} options={accounts.map((a) => [a.id, `${a.name} (${a.currency})`] as [string, string])}
                  onChange={(accountId) => setF({ ...f, accountId })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tw-amount">Amount{account ? ` (${account.currency})` : ''}</Label>
                <AmountInput id="tw-amount" value={f.amount} onChange={(amount) => setF({ ...f, amount })} placeholder="100,000,000" className="h-10 text-base" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tw-rate">Rate, % a year</Label>
                <Input id="tw-rate" type="number" step="0.01" min="0" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} placeholder="5.5"
                  className="h-10 text-base" />
              </div>
              <div className="space-y-1">
                <Label>Start</Label>
                <DateField label="Start" value={f.start} onChange={(start) => start && setF({ ...f, start })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tw-months">Term, months</Label>
                <Input id="tw-months" type="number" min="1" step="1" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} />
              </div>
              {(tpl?.terms.length ?? 0) > 1 && (
                <div className="flex flex-wrap gap-1 sm:col-span-2" role="group" aria-label="Usual terms">
                  {tpl!.terms.slice().sort((a, b) => a - b).map((m) => (
                    <Button key={m} size="sm" variant={f.months === String(m) ? 'secondary' : 'ghost'} onClick={() => setF({ ...f, months: String(m) })}>
                      {m < 12 || m % 12 ? `${m} mo` : `${m / 12} yr`}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            {result ? (
              <div className="bg-muted/40 rounded-md p-3 text-sm">
                Matures <span className="font-medium">{result.maturity}</span> · <AmountDisplay value={result.expected.net.toNumber()} currency={result.currency} className="font-medium" /> interest
                {result.expected.tax.gt(0) ? ' after tax' : ''} · <AmountDisplay value={result.expectedMaturityAmount.toNumber()} currency={result.currency} /> in all
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">Fill in the amount and rate to see what it will pay.</p>
            )}
          </div>
        )}

        {step === 2 && result && (
          <div className="space-y-4">
            <h3 className="text-base font-medium">Does this match your contract?</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
              <Fact label="Amount"><AmountDisplay value={result.principal.toNumber()} currency={result.currency} /></Fact>
              <Fact label="Rate">{result.ratePct.toString()}%{result.apyPct.minus(result.ratePct).abs().gt(0.005) ? ` (APY ${result.apyPct.toDecimalPlaces(2).toString()}%)` : ''}</Fact>
              <Fact label="Term">{f.months} months, {result.start} → {result.maturity}</Fact>
              <Fact label="Interest at maturity"><AmountDisplay value={result.expected.gross.toNumber()} currency={result.currency} /></Fact>
              {result.expected.tax.gt(0) && <Fact label="Tax withheld"><AmountDisplay value={result.expected.tax.toNumber()} currency={result.currency} /></Fact>}
              <Fact label="You get at maturity"><span className="font-medium"><AmountDisplay value={result.expectedMaturityAmount.toNumber()} currency={result.currency} /></span></Fact>
            </dl>
            <div className="bg-muted/40 space-y-1 rounded-md p-3 text-sm">
              <div><span className="text-muted-foreground">Product: </span>{custom ? 'Rules of its own' : tpl!.name}</div>
              <div><span className="text-muted-foreground">Withdrawing early: </span>
                {effective.access?.early === 'not-allowed' ? 'not allowed before maturity' : `pays ${describeEarly(effective.early)}`}
                {effective.penalties?.length ? `, plus ${effective.penalties.length} charge(s)` : ''}</div>
              {result.payments.length > 1 && <div><span className="text-muted-foreground">Payments: </span>{result.payments.length}, the last at maturity</div>}
            </div>
            {settings.fields.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium">Your fields</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {settings.fields.map((d) => (
                    <FieldInput key={d.id} def={d} value={fields[d.id] ?? ''} suggestions={fieldValues(terms, d.id)}
                      onChange={(v) => setFields({ ...fields, [d.id]: v })} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {errorsHere.length > 0 && <p className="text-destructive text-sm">{errorsHere.join(' ')}</p>}
        <DialogFooter className="gap-2">
          {step > 0 ? <Button variant="outline" onClick={() => { setTried(false); setStep(step - 1); }}>Back</Button>
            : <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>}
          {step < STEPS.length - 1 ? <Button onClick={next}>Next</Button> : <Button onClick={save}>Add term</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A large selectable card (one of a radio group). */
function Choice({ selected, onSelect, icon, title, line, badge, more, onMore }: {
  selected: boolean; onSelect: () => void; icon: React.ReactNode; title: string; line: string; badge?: string; more?: string; onMore?: () => void;
}) {
  return (
    <div className={`rounded-xl border-2 transition-colors ${selected ? 'border-primary bg-primary/5' : 'hover:bg-muted/40 border-transparent bg-muted/40'}`}>
      <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex w-full items-start gap-3 p-3 text-start">
        <span className="text-muted-foreground mt-0.5">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-medium">{title}{badge && <Badge variant="secondary" className="font-normal">{badge}</Badge>}</span>
          <span className="text-muted-foreground block text-sm">{line}</span>
        </span>
        {selected && <Icons.CheckCircle className="text-primary size-5 shrink-0" />}
      </button>
      {onMore && (
        <div className="px-3 pb-2">
          <button type="button" className="text-muted-foreground text-xs underline" onClick={onMore}>{more ? 'Less' : 'What it does'}</button>
          {more && <p className="text-muted-foreground mt-1 text-xs">{more}</p>}
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
