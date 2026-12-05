// The interest rule library (Settings → Templates): every built-in template with Add / Added, what it does in one line
// and in full, your own templates (edit, duplicate, delete), and rule packs in and out. It edits the settings draft;
// Settings' Save keeps it.
import {
  Badge, Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, Icons, Input, Label
} from '@wealthfolio/ui';
import { findRule } from '@fructus/engine';
import { useMemo, useState } from 'react';
import { COMPOUNDING, describe, PAYOUT } from '../lib/describe.ts';
import type { Rules, Term } from '../lib/engine.ts';
import { exportPack, readPack, type ImportItem } from '../lib/packs.ts';
import { duplicate, saveOwnTemplate, usage, type Settings } from '../lib/settings.ts';
import { addTemplate, BUILT_IN, COUNTRIES, isAdded, refOf, removeTemplate, type Template } from '../lib/templates.ts';
import { RulesFields, Select } from './RulesFields.tsx';
import { AmountInput } from './AmountInput.tsx';

interface Props {
  settings: Settings;
  terms: Term[];
  onChange: (s: Settings) => void;
  onExport: (content: string, name: string) => void;
}

/** What the rules do, in one line: "Simple interest · At maturity · 20.315% tax". Country and names are metadata. */
export function summaryOf(t: Template): string {
  const r = t.rules;
  const parts = [
    r.compounding === 'simple' ? 'Simple interest' : `${COMPOUNDING[r.compounding]} compounding`,
    r.payout === 'maturity' ? 'At maturity' : `Paid ${PAYOUT[r.payout].toLowerCase()}`,
    ...(r.taxPct ? [`${r.taxPct}% tax`] : []),
    ...(r.access?.early === 'not-allowed' ? ['Locked until maturity'] : [])
  ];
  return parts.join(' · ');
}

/** Lowercase, without accents: "Tiết kiệm" matches "tiet kiem". */
const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Everything a template can be found by: names, country (name and code), currency, keywords, what it does. */
const haystack = (t: Template) => fold([
  t.name, t.localName, t.country, t.country && COUNTRIES[t.country], t.insured?.currency, ...(t.keywords ?? []), summaryOf(t), t.note
].filter(Boolean).join(' '));

const statusOf = (t: Template) => (t.rule ? findRule(t.rule.id, t.rule.version)?.status : t.origin?.status);

type Filter = 'all' | 'added' | 'generic' | string;

export function TemplateLibrary({ settings: s, terms, onChange, onExport }: Props) {
  const [query, setQuery] = useState('');
  // Open on your own country when the list has one; everything else is a filter away.
  const [filter, setFilter] = useState<Filter>(() => s.selection.countries[0] ?? 'all');
  const [editing, setEditing] = useState<Template>();
  const [importing, setImporting] = useState(false);
  const set = (patch: Partial<Settings>) => onChange({ ...s, ...patch });

  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = (t: Template) => { const h = haystack(t); return words.every((w) => h.includes(w)); };
  const q = words.join(' ');
  // A search looks everywhere; otherwise the filter applies.
  const builtIns = useMemo(() => BUILT_IN.filter((t) =>
    (q || filter === 'all' || (filter === 'added' && isAdded(s.selection, t)) || (filter === 'generic' && !t.country) || t.country === filter) && matches(t)),
  [filter, q, s.selection]);
  const groups = useMemo(() => {
    const out = new Map<string, Template[]>();
    for (const t of builtIns) out.set(t.country ?? '', [...(out.get(t.country ?? '') ?? []), t]);
    return [...out];
  }, [builtIns]);
  const oneGroup = groups.length === 1;
  const own = s.ownTemplates.filter((t) => (q || filter === 'all' || filter === 'added' || filter === t.country || (filter === 'generic' && !t.country)) && matches(t));
  const addedCount = BUILT_IN.filter((t) => isAdded(s.selection, t)).length;

  const saveOwn = (t: Template) => set({ ownTemplates: saveOwnTemplate(s.ownTemplates, t) });

  return (
    <div className="space-y-4">
      <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-muted-foreground text-sm">
                How banks pay interest, as templates for your terms. Add the ones you use; {addedCount} of {BUILT_IN.length} are in your list.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setImporting(true)}><Icons.Download className="me-1 h-4 w-4" />Import</Button>
              <Button size="sm" variant="outline" disabled={!s.ownTemplates.length}
                title={s.ownTemplates.length ? undefined : 'Make or import a template first'}
                onClick={() => onExport(`${JSON.stringify(exportPack(s.ownTemplates), null, 2)}\n`, 'fructus-rules.json')}>Export yours</Button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input aria-label="Search templates" placeholder="Search: country, product name, FD, tiết kiệm…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Select id="rl-filter" value={filter} onChange={setFilter} options={[
              ['all', 'All templates'], ['added', 'In your list'], ['generic', 'Generic'],
              ...Object.entries(COUNTRIES).map(([c, n]) => [c, n] as [string, string])
            ]} />
          </div>
      </div>
      <div>
          {own.length > 0 && (
            <>
              <h3 className="text-muted-foreground mb-1 text-xs font-medium uppercase tracking-wide">Your templates</h3>
              <ul className="divide-y">
                {own.map((t) => (
                  <Row key={t.id} t={t} s={s} terms={terms}
                    action={<>
                      <Button size="sm" variant="outline" onClick={() => setEditing(t)}>Edit</Button>
                      <DeleteButton disabled={usage(t.id, terms) > 0 || s.defaultTemplate === t.id}
                        onDelete={() => set({ ownTemplates: s.ownTemplates.filter((x) => x.id !== t.id) })} />
                    </>}
                    onDuplicate={() => saveOwn(duplicate(t, s.ownTemplates))} onDefault={() => set({ defaultTemplate: t.id })} />
                ))}
              </ul>
            </>
          )}
          <div className="mb-1 mt-4 flex items-center justify-between first:mt-0">
            <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Built-in templates</h3>
            <Button size="sm" variant="ghost" onClick={() => setEditing({ ...duplicate(BUILT_IN[0], s.ownTemplates), name: 'My template' })}>
              <Icons.Plus className="me-1 h-4 w-4" />New template
            </Button>
          </div>
          {!builtIns.length && <p className="text-muted-foreground py-6 text-center text-sm">No template matches.</p>}
          {groups.map(([country, list]) => (
            <section key={country || 'generic'}>
              {!oneGroup && <h4 className="text-muted-foreground mt-3 text-sm font-medium">{country ? COUNTRIES[country] ?? country : 'Generic'}</h4>}
              <ul className="divide-y">
            {list.map((t) => {
              const added = isAdded(s.selection, t);
              const used = usage(t.id, terms) + (s.defaultTemplate === t.id ? 1 : 0);
              return (
                <Row key={t.id} t={t} s={s} terms={terms}
                  action={!t.country ? <Badge variant="secondary" className="font-normal">Always available</Badge>
                    : added ? (
                      <Button size="sm" variant="ghost" disabled={used > 0} title={used ? 'Used by a term or as the default' : 'Take it out of your list'}
                        onClick={() => set({ selection: removeTemplate(s.selection, t.id) })}>
                        <Icons.Check className="me-1 h-4 w-4" />Added
                      </Button>
                    ) : <Button size="sm" variant="outline" onClick={() => set({ selection: addTemplate(s.selection, t.id) })}>Add</Button>}
                  onDuplicate={() => { const c = duplicate(t, s.ownTemplates); saveOwn(c); setEditing(c); }}
                  onDefault={added ? () => set({ defaultTemplate: t.id }) : undefined} />
              );
            })}
          </ul>
            </section>
          ))}
          <p className="text-muted-foreground mt-4 text-xs">
            Built-ins are starting points from public descriptions of typical products (marked community), not one bank’s terms: duplicate
            one to match yours. Corrections are welcome, with a source.
          </p>
      </div>

      {editing && <TemplateDialog template={editing} onClose={() => setEditing(undefined)} onSave={(t) => { saveOwn(t); setEditing(undefined); }} />}
      {importing && <ImportDialog own={s.ownTemplates} onClose={() => setImporting(false)}
        onAdd={(added) => { set({ ownTemplates: [...s.ownTemplates, ...added] }); setImporting(false); }} />}
    </div>
  );
}

function Row({ t, s, terms, action, onDuplicate, onDefault }: {
  t: Template; s: Settings; terms: Term[]; action: React.ReactNode; onDuplicate: () => void; onDefault?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const used = usage(t.id, terms);
  const status = statusOf(t);
  const older = new Map<number, number>();
  const ref = refOf(t);
  for (const x of terms) if (x.templateId === t.id && x.snapshot && ref && x.snapshot.ruleVersion !== ref.version)
    older.set(x.snapshot.ruleVersion, (older.get(x.snapshot.ruleVersion) ?? 0) + 1);
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <button type="button" className="min-w-0 flex-1 text-start" aria-expanded={open} onClick={() => setOpen(!open)}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{t.name}</span>
            {s.defaultTemplate === t.id && <Badge variant="secondary" className="font-normal">Default</Badge>}
            {used > 0 && <Badge variant="secondary" className="font-normal">{used} in use</Badge>}
          </div>
          <div className="text-muted-foreground text-sm">{summaryOf(t)}</div>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          <Button size="sm" variant="ghost" aria-label={open ? 'Hide details' : 'Show details'} onClick={() => setOpen(!open)}>
            <Icons.ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </Button>
        </div>
      </div>
      {open && (
        <div className="bg-muted/40 mt-2 space-y-2 rounded-md p-3 text-sm">
          <p>{describe(t.rules)}</p>
          {t.note && <p className="text-muted-foreground">{t.note}</p>}
          <dl className="text-muted-foreground grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
            <dt>Country</dt><dd className="sm:col-span-3">{t.country ? `${COUNTRIES[t.country] ?? t.country} (${t.country})` : 'Any (generic)'}</dd>
            {t.localName && <><dt>Local name</dt><dd className="sm:col-span-3">{t.localName}</dd></>}
            {t.keywords?.length ? <><dt>Also called</dt><dd className="sm:col-span-3">{t.keywords.join(', ')}</dd></> : null}
            {t.rule && <><dt>Rule</dt><dd className="sm:col-span-3">{t.rule.id} · version {t.rule.version}{status ? ` · ${status}` : ''}</dd></>}
            {t.origin && <><dt>Imported</dt><dd className="sm:col-span-3">{t.origin.ruleId} v{t.origin.ruleVersion} · {t.origin.status}{t.origin.sources.length ? ` · ${t.origin.sources.map((x) => x.title).join('; ')}` : ' · no sources'}</dd></>}
            {t.insured && <><dt>Insured</dt><dd className="sm:col-span-3">{t.insured.limit.toLocaleString()} {t.insured.currency} per bank</dd></>}
            <dt>Usual terms</dt><dd className="sm:col-span-3">{t.terms.join(', ')} months</dd>
            {older.size > 0 && <><dt>Older versions</dt><dd className="sm:col-span-3">{[...older].map(([v, n]) => `${n} term(s) on v${v}`).join(', ')}: open a term’s menu to update</dd></>}
          </dl>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={onDuplicate}><Icons.Copy className="me-1 h-4 w-4" />Duplicate to edit</Button>
            {onDefault && s.defaultTemplate !== t.id && <Button size="sm" variant="ghost" onClick={onDefault}>Use for new terms</Button>}
          </div>
        </div>
      )}
    </li>
  );
}

function DeleteButton({ disabled, onDelete }: { disabled: boolean; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  if (disabled) return <Button size="sm" variant="ghost" disabled title="Used by a term or as the default"><Icons.Trash className="h-4 w-4" /></Button>;
  return sure
    ? <Button size="sm" variant="destructive" onClick={onDelete} onBlur={() => setSure(false)}>Delete?</Button>
    : <Button size="sm" variant="ghost" aria-label="Delete template" onClick={() => setSure(true)}><Icons.Trash className="h-4 w-4" /></Button>;
}

/** Your template's name, rules, usual terms and insurance limit. */
function TemplateDialog({ template, onClose, onSave }: { template: Template; onClose: () => void; onSave: (t: Template) => void }) {
  const [t, setT] = useState(template);
  const [termsText, setTermsText] = useState(template.terms.join(', '));
  const upd = (patch: Partial<Template>) => setT((x) => ({ ...x, ...patch }));
  const termsList = termsText.split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 600);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Your template</DialogTitle>
          <DialogDescription>Set it to your bank’s terms. Terms already using it keep the rules they were made with: update each from its menu when your contract changes.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="tpl-name">Name</Label>
            <Input id="tpl-name" value={t.name} onChange={(e) => upd({ name: e.target.value })} />
          </div>
          <RulesFields idPrefix="tpl" value={t.rules} onChange={(rules: Rules) => upd({ rules })} />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="tpl-terms">Usual terms (months)</Label>
              <Input id="tpl-terms" value={termsText} placeholder="12, 6, 3" onChange={(e) => setTermsText(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-ins">Insured per bank</Label>
              <AmountInput id="tpl-ins" value={t.insured ? String(t.insured.limit) : ''} placeholder="None"
                onChange={(v) => upd({ insured: v && Number(v) >= 0 ? { limit: Number(v), currency: t.insured?.currency ?? '' } : undefined })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-ccy">In currency</Label>
              <Input id="tpl-ccy" maxLength={3} value={t.insured?.currency ?? ''} placeholder="VND" disabled={!t.insured}
                onChange={(e) => t.insured && upd({ insured: { ...t.insured, currency: e.target.value.toUpperCase() } })} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tpl-note">Note</Label>
            <Input id="tpl-note" value={t.note} placeholder="What varies, where the terms come from" onChange={(e) => upd({ note: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!t.name.trim() || !termsList.length} onClick={() => onSave({ ...t, name: t.name.trim(), terms: termsList })}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A rule pack pasted in, checked, reviewed rule by rule, and only the picked ones added. */
function ImportDialog({ own, onClose, onAdd }: { own: Template[]; onClose: () => void; onAdd: (t: Template[]) => void }) {
  const [text, setText] = useState('');
  const [read, setRead] = useState<{ items: ImportItem[]; picked: Set<string> } | { errors: string[] }>();
  const check = () => {
    const r = readPack(text, own);
    setRead(r.ok ? { items: r.value, picked: new Set(r.value.filter((i) => !i.sameAs).map((i) => i.presetId)) } : { errors: r.errors });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import a rule pack</DialogTitle>
          <DialogDescription>
            Paste a Fructus rule pack (JSON), from a friend, a forum or the community library. It is checked first and nothing in it is
            run; you see each rule and pick what to add. Imported rules are only as good as their source.
          </DialogDescription>
        </DialogHeader>
        <textarea className="bg-background w-full rounded-md border p-2 font-mono text-xs" rows={6} value={text}
          aria-label="Rule pack JSON" placeholder='{"schemaVersion": 1, "rules": [...], "presets": [...]}'
          onChange={(e) => { setText(e.target.value); setRead(undefined); }} />
        {read && 'errors' in read && <ul className="text-destructive space-y-1 text-xs">{read.errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}</ul>}
        {read && 'items' in read && (
          <ul className="space-y-2">
            {read.items.map((i) => (
              <li key={i.presetId} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                <Checkbox className="mt-0.5" checked={read.picked.has(i.presetId)}
                  onCheckedChange={(v: boolean) => setRead({ ...read, picked: new Set(v ? [...read.picked, i.presetId] : [...read.picked].filter((x) => x !== i.presetId)) })} />
                <div className="flex-1 space-y-0.5">
                  <div className="font-medium">{i.template.name} <Badge variant="secondary" className="ms-1 font-normal">{i.rule.status}</Badge></div>
                  <div className="text-muted-foreground text-xs">{summaryOf(i.template)} · {i.rule.id} v{i.rule.version}</div>
                  <div className="text-muted-foreground text-xs">{describe(i.template.rules)}</div>
                  <div className="text-muted-foreground text-xs">
                    {i.rule.sources?.length ? `Sources: ${i.rule.sources.map((x) => `${x.title}${x.url ? ` (${x.url})` : ''}`).join('; ')}` : 'No sources given.'}
                  </div>
                  {i.sameAs && <div className="text-xs">Same rules as “{i.sameAs}”.</div>}
                  {i.failedExamples > 0 && <div className="text-destructive text-xs">{i.failedExamples} worked example figure(s) in this rule do not match what the engine calculates: check the rule before using it.</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {read && 'items' in read
            ? <Button disabled={!read.picked.size} onClick={() => onAdd(read.items.filter((i) => read.picked.has(i.presetId)).map((i) => i.template))}>
                Add {read.picked.size} to your templates
              </Button>
            : <Button disabled={!text.trim()} onClick={check}>Check</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
