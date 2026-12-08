import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label,
  Switch, Tabs, TabsContent, TabsList, TabsTrigger
} from '@wealthfolio/ui';
import { useEffect, useState } from 'react';
import { describe } from '../lib/describe.ts';
import type { Term } from '../lib/engine.ts';
import { templateList, type Settings } from '../lib/settings.ts';
import { BUILT_IN, type Template } from '../lib/templates.ts';
import type { Account } from '../hooks/useDeposits.ts';
import { AmountInput } from './AmountInput.tsx';
import { FieldsEditor } from './FieldsEditor.tsx';
import { InflationSettings } from './InflationSettings.tsx';
import { InsuranceSettings } from './InsuranceSettings.tsx';
import { Select } from './RulesFields.tsx';
import { SettingsRow, SettingsSection } from './SettingsSection.tsx';
import { TemplateLibrary } from './TemplateLibrary.tsx';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: Settings;
  terms: Term[];
  accounts: Account[];
  onSave: (s: Settings) => void;
  /** Saves a file (your templates exported as a rule pack). */
  onExport: (content: string, name: string) => void;
  /** The tab to open on. */
  tab?: SettingsTab;
  /** Currencies your terms are in (for the inflation inputs). */
  currencies: string[];
  /** Opens Report a problem (and closes Settings). */
  onReport: () => void;
}

export type SettingsTab = 'general' | 'templates' | 'fields';

export function SettingsDialog({ open, onOpenChange, settings, terms, accounts, onSave, onExport, tab: initialTab = 'general', currencies, onReport }: Props) {
  const [s, setS] = useState(settings);
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  useEffect(() => {
    if (open) {
      setS(settings);
      setTab(initialTab);
    }
  }, [open, settings, initialTab]);
  const set = (patch: Partial<Settings>) => setS((x) => ({ ...x, ...patch }));
  const list = templateList(s, terms);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Your templates, your fields, and how this page works. Nothing changes until you save.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v: SettingsTab) => setTab(v)}>
          <TabsList>
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="templates">Templates</TabsTrigger>
            <TabsTrigger value="fields">Fields</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-5 pt-4">
            <SettingsSection title="New terms">
              <div className="space-y-1">
                <Label htmlFor="st-default" className="font-normal">Template for new terms</Label>
                <Select id="st-default" value={s.defaultTemplate} options={list.map((t) => [t.id, label(t)] as [string, string])}
                  onChange={(defaultTemplate) => set({ defaultTemplate })} />
                <p className="text-muted-foreground text-xs">
                  {describe((list.find((t) => t.id === s.defaultTemplate) ?? BUILT_IN[0]).rules)}{' '}
                  <button type="button" className="underline" onClick={() => setTab('templates')}>Add or change templates</button>
                </p>
              </div>
            </SettingsSection>

            <SettingsSection title="Interest payments">
              <SettingsRow id="st-late" label="A payment is late after" hint="Days past its due date with no interest recorded">
                <Input id="st-late" type="number" min="0" step="1" value={s.lateAfterDays}
                  onChange={(e) => set({ lateAfterDays: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
              </SettingsRow>
              <label className="flex items-start justify-between gap-3 text-sm">
                <span className="min-w-0 flex-1">
                  Offer to record interest
                  <span className="text-muted-foreground block text-xs">
                    A due payment gets a button that saves it as an Interest activity, once. Leave it off if your interest reaches
                    Wealthfolio another way (a sync or an import), or it counts twice.
                  </span>
                </span>
                <Switch checked={s.recordInterest} onCheckedChange={(recordInterest: boolean) => set({ recordInterest })} />
              </label>
            </SettingsSection>

            <SettingsSection title="Deposit insurance"
              description="Principal plus interest earned at one bank, above its currency's limit, shows a warning. The add-on's figures are each country's scheme as it knows them; type your own to replace one.">
              <SettingsRow id="st-ins" label="Group terms by" hint="The field that names the bank">
                <Select id="st-ins" value={s.insuranceField}
                  options={[['', 'No check'] as [string, string], ...s.fields.map((f) => [f.id, f.label] as [string, string])]}
                  onChange={(insuranceField) => set({ insuranceField })} />
              </SettingsRow>
              <InsuranceSettings currencies={currencies} value={s.insuranceLimits} disabled={!s.insuranceField}
                onChange={(insuranceLimits) => set({ insuranceLimits })} />
            </SettingsSection>

            {accounts.length > 0 && (
              <SettingsSection title="Need money?"
                description="Cash to keep aside on each account: the planner never uses it. Wealthfolio balances and the Liquidity totals stay as they are.">
                {accounts.map((a) => (
                  <SettingsRow key={a.id} id={`st-reserve-${a.id}`} label={a.name} hint={a.currency}>
                    <AmountInput id={`st-reserve-${a.id}`} placeholder="None"
                      value={s.cashReserves?.[a.id] === undefined ? '' : String(s.cashReserves[a.id])}
                      onChange={(v) => {
                        const next = { ...(s.cashReserves ?? {}) };
                        const amount = Number(v);
                        if (v.trim() === '' || !(amount > 0)) delete next[a.id];
                        else next[a.id] = amount;
                        set({ cashReserves: Object.keys(next).length ? next : undefined });
                      }} />
                  </SettingsRow>
                ))}
              </SettingsSection>
            )}

            {currencies.length > 0 && (
              <SettingsSection title="Inflation"
                description="For the yield after inflation in Liquidity. Use your own figure or the latest official one; the add-on looks nothing up.">
                <InflationSettings currencies={currencies} value={s.inflation} onChange={(inflation) => set({ inflation })} />
              </SettingsSection>
            )}

            <SettingsSection title="Report a problem" description="Something wrong? Open a bug report with the add-on's version filled in.">
              <div><Button type="button" variant="outline" size="sm" onClick={onReport}>Report a problem…</Button></div>
            </SettingsSection>
          </TabsContent>

          <TabsContent value="templates" className="pt-4">
            <TemplateLibrary settings={s} terms={terms} onChange={setS} onExport={onExport} />
          </TabsContent>

          <TabsContent value="fields" className="pt-4">
            <FieldsEditor fields={s.fields} onChange={(fields) => set({ fields, insuranceField: fields.some((f) => f.id === s.insuranceField) ? s.insuranceField : '' })} />
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => { onSave({ ...s, onboarded: true }); onOpenChange(false); }}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const label = (t: Template) => `${t.name}${t.builtIn ? '' : ' (yours)'}`;
