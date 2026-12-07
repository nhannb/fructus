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
}

export type SettingsTab = 'general' | 'templates' | 'fields';

export function SettingsDialog({ open, onOpenChange, settings, terms, accounts, onSave, onExport, tab: initialTab = 'general', currencies }: Props) {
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

          <TabsContent value="general" className="space-y-4 pt-4">
            <div className="space-y-1">
              <Label htmlFor="st-default">Template for new terms</Label>
              <Select id="st-default" value={s.defaultTemplate} options={list.map((t) => [t.id, label(t)] as [string, string])}
                onChange={(defaultTemplate) => set({ defaultTemplate })} />
              <p className="text-muted-foreground text-xs">
                {describe((list.find((t) => t.id === s.defaultTemplate) ?? BUILT_IN[0]).rules)}{' '}
                <button type="button" className="underline" onClick={() => setTab('templates')}>Add or change templates</button>
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="st-late">A payment is late after (days)</Label>
                <Input id="st-late" type="number" min="0" step="1" value={s.lateAfterDays}
                  onChange={(e) => set({ lateAfterDays: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="st-ins">Deposit insurance check groups terms by</Label>
                <Select id="st-ins" value={s.insuranceField}
                  options={[['', 'No check'] as [string, string], ...s.fields.map((f) => [f.id, f.label] as [string, string])]}
                  onChange={(insuranceField) => set({ insuranceField })} />
              </div>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <Switch checked={s.recordInterest} onCheckedChange={(recordInterest: boolean) => set({ recordInterest })} />
              <span>
                Offer to record interest
                <span className="text-muted-foreground block text-xs">
                  A due payment gets a button that saves it as an Interest activity, once. Leave it off if your interest reaches Wealthfolio
                  another way (a sync or an import), or it counts twice.
                </span>
              </span>
            </label>
            <section className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold">Cash reserve for Need money?</h3>
                <p className="text-muted-foreground text-xs">These amounts stay out of the planner’s available cash. They do not change Wealthfolio balances or the Liquidity totals.</p>
              </div>
              {accounts.map((a) => (
                <div key={a.id} className="flex items-center gap-3">
                  <Label htmlFor={`st-reserve-${a.id}`} className="min-w-0 flex-1 truncate">{a.name} ({a.currency})</Label>
                  <AmountInput id={`st-reserve-${a.id}`} aria-label={`Cash reserve for ${a.name}`} className="w-36"
                    value={s.cashReserves?.[a.id] === undefined ? '' : String(s.cashReserves[a.id])}
                    onChange={(v) => {
                      const next = { ...(s.cashReserves ?? {}) };
                      if (v.trim() === '') delete next[a.id];
                      else {
                        const amount = Number(v);
                        if (!Number.isFinite(amount) || amount < 0) return;
                        if (amount === 0) delete next[a.id];
                        else next[a.id] = amount;
                      }
                      set({ cashReserves: Object.keys(next).length ? next : undefined });
                    }} />
                </div>
              ))}
            </section>
            <InsuranceSettings currencies={currencies} value={s.insuranceLimits} disabled={!s.insuranceField}
              onChange={(insuranceLimits) => set({ insuranceLimits })} />
            <InflationSettings currencies={currencies} value={s.inflation} onChange={(inflation) => set({ inflation })} />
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
