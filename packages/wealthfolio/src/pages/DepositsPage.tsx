import type { AddonContext } from '@wealthfolio/addon-sdk';
import {
  AmountDisplay, AnimatedToggleGroup, Badge, Button, Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent,
  DialogDescription, DialogFooter, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, Icons, Page, PageContent, PageHeader, useIsMobile
} from '@wealthfolio/ui';
import { daysBetween, today as todayIn } from '@fructus/engine';
import { useMemo, useState } from 'react';
import { AccountTable } from '../components/AccountTable.tsx';
import { LiquidityView } from '../components/LiquidityView.tsx';
import { RenewDialog } from '../components/RenewDialog.tsx';
import { SettingsDialog, type SettingsTab } from '../components/SettingsDialog.tsx';
import { SummaryCards } from '../components/SummaryCards.tsx';
import { TermCards } from '../components/TermCards.tsx';
import { TermDialog } from '../components/TermDialog.tsx';
import { TermWizard } from '../components/TermWizard.tsx';
import { UpgradeDialog } from '../components/UpgradeDialog.tsx';
import { WithdrawDialog } from '../components/WithdrawDialog.tsx';
import {
  useDeposits, useRecordInterest, useSaveFile, useSaveSettings, useSaveTerms, type Account, type DepositsData
} from '../hooks/useDeposits.ts';
import { calendar } from '../lib/calendar.ts';
import { coverage } from '../lib/coverage.ts';
import { describe } from '../lib/describe.ts';
import { paymentsCsv, termsCsv } from '../lib/csv.ts';
import { figures, plus, schedule, total, type Payment, type Term } from '../lib/engine.ts';
import { insurance, insuranceLimits } from '../lib/insurance.ts';
import { matchTerms } from '../lib/matching.ts';
import { renew } from '../lib/renewal.ts';
import { CUSTOM, resolved, ruleRefOf, rulesFor, upgradeRule, withSnapshot, type Settings } from '../lib/settings.ts';
import { BUILT_IN, templateOf } from '../lib/templates.ts';

// The engine merges each term's rules over a base; terms come with their rules resolved, so the base is never used.
type View = 'table' | 'liquidity' | 'archive';
const BASE = BUILT_IN[0].rules;

export function DepositsPage({ ctx }: { ctx: AddonContext }) {
  const q = useDeposits(ctx);
  const isMobile = useIsMobile();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const openSettings = (tab: SettingsTab) => { setSettingsTab(tab); setSettingsOpen(true); };
  const [editing, setEditing] = useState<{ open: boolean; term?: Term }>({ open: false });
  const [view, setView] = useState<View>('table');
  const [plannerTick, setPlannerTick] = useState(0);
  const saveSettings = useSaveSettings(ctx);
  const saveFile = useSaveFile(ctx);
  const d = q.data;

  const exportCsv = (kind: 'terms' | 'payments') => {
    if (!d) return;
    const accounts = new Map(d.accounts.map((a) => [a.id, a]));
    const terms = resolved(d.terms.filter((t) => !t.closedAt), d.settings);
    const matched = matchTerms(resolved(d.terms, d.settings), BASE, d.paid, d.postings, todayIn());
    const c = {
      today: todayIn(), base: BASE, matched, lateAfterDays: d.settings.lateAfterDays, fields: d.settings.fields,
      accountOf: (id: string) => accounts.get(id), templateName: (t: Term) => nameOf(t, d.settings)
    };
    const content = kind === 'terms' ? termsCsv(terms, c) : paymentsCsv(terms, c);
    saveFile.mutate({ content, name: `term-deposits${kind === 'payments' ? '-payments' : ''}-${todayIn()}.csv` });
  };

  const needMoney = () => {
    setView('liquidity');
    setPlannerTick((n) => n + 1);
  };
  const actions = (
    <div className="flex gap-2">
      {Boolean(d?.terms.length) && (
        <Button variant="secondary" size={isMobile ? 'icon' : 'default'} aria-label="Need money?" onClick={needMoney}>
          <Icons.HandCoins className={isMobile ? 'h-4 w-4' : 'me-2 h-4 w-4'} />{!isMobile && 'Need money?'}
        </Button>
      )}
      <Button variant="outline" size={isMobile ? 'icon' : 'default'} aria-label="Settings" onClick={() => openSettings('general')} disabled={!d}>
        {isMobile ? <Icons.Settings className="h-4 w-4" /> : 'Settings'}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size={isMobile ? 'icon' : 'default'} aria-label="Export" disabled={!d?.terms.length} />}>
          {isMobile ? <Icons.Download className="h-4 w-4" /> : 'Export'}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => exportCsv('terms')}>Terms (CSV)</DropdownMenuItem>
          <DropdownMenuItem onClick={() => exportCsv('payments')}>Payments (CSV)</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button size={isMobile ? 'icon' : 'default'} aria-label="Add term" onClick={() => setEditing({ open: true })} disabled={!d?.accounts.length}>
        {isMobile ? <Icons.Plus className="h-4 w-4" /> : 'Add term'}
      </Button>
    </div>
  );
  return (
    <Page>
      <PageHeader heading="Term deposits" text={isMobile ? undefined : 'Fixed-term deposits on your cash accounts: interest, maturities and renewals.'} actions={actions} />
      <PageContent>
        {q.isLoading && <p className="text-muted-foreground text-sm">Loading…</p>}
        {q.error && <p className="text-destructive text-sm">Could not load: {(q.error as Error).message}</p>}
        {d && (
          <>
            {d.terms.length > 0 && (
              <div className="mb-4 flex justify-end">
                <AnimatedToggleGroup variant="secondary" size={isMobile ? 'xs' : 'sm'} value={view} onValueChange={setView}
                  items={[{ value: 'table', label: 'Terms' }, { value: 'liquidity', label: 'Liquidity' }, { value: 'archive', label: 'Archive' }]} />
              </div>
            )}
            <Deposits ctx={ctx} data={d} view={view} isMobile={isMobile} onEdit={(term) => setEditing({ open: true, term })}
              onSettings={() => openSettings('general')} onArchive={() => setView('archive')} plannerTick={plannerTick} />
            <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} settings={d.settings} terms={d.terms} accounts={d.accounts} tab={settingsTab}
              currencies={[...new Set(d.terms.filter((t) => !t.closedAt).map((t) => d.accounts.find((a) => a.id === t.accountId)?.currency).filter((c): c is string => Boolean(c)))]}
              onSave={(s) => saveSettings.mutate(s)} onExport={(content, name) => saveFile.mutate({ content, name })} />
            <TermEditor ctx={ctx} data={d} open={editing.open} term={editing.term} onOpenChange={(open) => setEditing({ open })} />
          </>
        )}
      </PageContent>
    </Page>
  );
}

const nameOf = (t: Term, s: Settings) => (t.templateId === CUSTOM ? 'Custom rules' : templateOf(t.templateId, s.ownTemplates).name);

function TermArchive({ terms, accounts, settings, onReopen, onDelete }: {
  terms: Term[]; accounts: Map<string, Account>; settings: Settings;
  onReopen: (t: Term) => void; onDelete: (t: Term) => void;
}) {
  const [deleting, setDeleting] = useState<Term>();
  if (!terms.length) return <Card><CardContent className="text-muted-foreground p-6 text-sm">No closed terms yet.</CardContent></Card>;
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">Closed terms and renewal periods are kept here, outside active calculations.</p>
      {terms.map((t) => {
        const currency = accounts.get(t.accountId)?.currency ?? 'XXX';
        return (
          <Card key={t.id}>
            <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">{nameOf(t, settings)}</CardTitle>
                <p className="text-muted-foreground text-sm">{accounts.get(t.accountId)?.name ?? 'Account not found'} · closed {t.closedAt}</p>
              </div>
              <div className="flex flex-col items-end">
                <AmountDisplay value={t.amount} currency={currency} />
                <span className="text-muted-foreground text-xs">final principal</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm">
                Started {t.start} · {t.months} months at {t.rate}% a year
                {t.closedInterest !== undefined && (
                  <span className="text-muted-foreground"> · Closing interest <AmountDisplay value={t.closedInterest} currency={currency} /> ({t.closedInterestBasis})</span>
                )}
              </div>
              {t.history?.length ? (
                <details className="text-sm">
                  <summary className="cursor-pointer">Renewal history ({t.history.length} period{t.history.length === 1 ? '' : 's'})</summary>
                  <ol className="mt-2 space-y-2 border-s-2 ps-3">
                    {t.history.map((h, i) => (
                      <li key={`${h.start}:${i}`}>
                        <div>Period {i + 1}: {h.start} · {h.months} months · {h.rate}% · principal <AmountDisplay value={h.amount} currency={currency} /></div>
                        {h.rolloverBasis === 'actual' && <p className="text-muted-foreground text-xs">Actual interest <AmountDisplay value={h.paid ?? h.rolledOverInterest ?? 0} currency={currency} /> was rolled into the next principal.</p>}
                        {h.rolloverBasis === 'estimated' && <p className="text-muted-foreground text-xs">Estimated interest <AmountDisplay value={h.rolledOverInterest ?? 0} currency={currency} /> was rolled into the next principal; no matching payment was recorded.</p>}
                        {h.rolloverBasis === 'none' && <p className="text-muted-foreground text-xs">
                          {h.paid !== null
                            ? <>Actual interest <AmountDisplay value={h.paid} currency={currency} /> was paid out; principal only was renewed.</>
                            : 'Principal only was renewed; interest was not rolled over.'}
                        </p>}
                        {!h.rolloverBasis && <p className="text-muted-foreground text-xs">{h.paid === null ? 'No actual interest amount was recorded in this legacy history entry.' : <>Recorded interest <AmountDisplay value={h.paid} currency={currency} />.</>}</p>}
                        {h.rules && (
                          <details className="text-muted-foreground mt-1 text-xs">
                            <summary className="cursor-pointer">Rules used{h.rule ? `: ${h.rule.id} v${h.rule.version}` : ''}</summary>
                            <p className="mt-1">{describe(h.rules)}</p>
                          </details>
                        )}
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => onReopen(t)}>Reopen</Button>
                <Button variant="destructive" onClick={() => setDeleting(t)}>Delete permanently</Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this archived term?</DialogTitle>
            <DialogDescription>Only the add-on’s archived record and renewal history will be removed. Wealthfolio accounts and activities are not touched.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { onDelete(deleting!); setDeleting(undefined); }}>Delete permanently</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TermEditor({ ctx, data, open, term, onOpenChange }: { ctx: AddonContext; data: DepositsData; open: boolean; term?: Term; onOpenChange: (o: boolean) => void }) {
  const save = useSaveTerms(ctx);
  // Adding is a three-step wizard; editing an existing term is one form with every field.
  if (!term) {
    return (
      <TermWizard open={open} onOpenChange={onOpenChange} accounts={data.accounts} settings={data.settings} terms={data.terms} today={todayIn()}
        onSave={(t) => save.mutate([...data.terms, withSnapshot(t, data.settings.ownTemplates)])} />
    );
  }
  return (
    <TermDialog open={open} onOpenChange={onOpenChange} accounts={data.accounts} settings={data.settings} terms={data.terms}
      term={term} today={todayIn()}
      onSave={(t) => {
        // An edit on the same template keeps the rule version the term was made with.
        const kept = term?.snapshot && term.templateId === t.templateId ? { ...t, snapshot: term.snapshot } : t;
        save.mutate(data.terms.map((x) => (x.id === t.id ? withSnapshot(kept, data.settings.ownTemplates) : x)));
      }} />
  );
}

function Deposits({ ctx, data, view, isMobile, onEdit, onSettings, onArchive, plannerTick }: {
  ctx: AddonContext; data: DepositsData; view: View; isMobile: boolean; onEdit: (t: Term) => void; onSettings: () => void;
  onArchive: () => void; plannerTick: number;
}) {
  const save = useSaveTerms(ctx);
  const record = useRecordInterest(ctx);
  const [renewing, setRenewing] = useState<Term | undefined>();
  const [deleting, setDeleting] = useState<Term | undefined>();
  const [upgrading, setUpgrading] = useState<Term | undefined>();
  const [simulating, setSimulating] = useState<Term | undefined>();
  const today = todayIn();
  const { accounts, balances, paid, settings } = data;
  const rawAll = data.terms;
  // Split once per change of the stored terms, so everything computed from them is kept between renders.
  const { raw, archivedRaw } = useMemo(() => ({
    raw: rawAll.filter((t) => !t.closedAt), archivedRaw: rawAll.filter((t) => Boolean(t.closedAt))
  }), [rawAll]);
  const terms = useMemo(() => resolved(raw, settings), [raw, settings]);
  const archived = useMemo(() => resolved(archivedRaw, settings), [archivedRaw, settings]);
  const rawOf = (t: Term) => raw.find((x) => x.id === t.id)!;
  const byId = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  // Closed terms keep the interest the bank paid them: matched together with the active ones, so a closed term's
  // payment is never taken for another term on the same account.
  const matched = useMemo(() => matchTerms([...terms, ...archived], BASE, paid, data.postings, today), [terms, archived, paid, data.postings, today]);
  const cover = coverage(terms, balances);
  const insured = insurance(terms, today, BASE, settings.insuranceField, insuranceLimits(settings.insuranceLimits), (id) => byId.get(id)?.currency);
  const templateName = (t: Term) => nameOf(t, settings);
  const insField = settings.fields.find((f) => f.id === settings.insuranceField);

  if (view === 'archive') {
    return (
      <TermArchive terms={archived} accounts={byId} settings={settings}
        onReopen={(t) => {
          const { closedAt: _, closedInterest: __, closedInterestBasis: ___, ...reopened } = t;
          save.mutate(rawAll.map((x) => (x.id === t.id ? reopened : x)));
        }}
        onDelete={(t) => save.mutate(rawAll.filter((x) => x.id !== t.id))} />
    );
  }

  if (!terms.length) {
    return (
      <Card>
        <CardContent className="text-muted-foreground p-6 text-sm">
          {archived.length
            ? <>{accounts.length ? 'No active terms. ' : 'No active terms or cash accounts. '}<Button variant="link" className="h-auto p-0" onClick={onArchive}>View the archive</Button> or add a new term.</>
            : accounts.length
            ? 'No terms yet. Add one with “Add term”: it sits on one of your cash accounts.'
            : 'Term deposits sit on cash accounts. Create a cash account in Wealthfolio first.'}
        </CardContent>
      </Card>
    );
  }

  // Totals per currency (accounts may differ).
  const totals = new Map<string, { inTerms: number; earned: number; atMaturity: number }>();
  let next: { date: string; days: number; t: Term } | undefined;
  for (const t of terms) {
    const ccy = byId.get(t.accountId)?.currency ?? '';
    const f = figures(t, today, BASE);
    const s = totals.get(ccy) ?? { inTerms: 0, earned: 0, atMaturity: 0 };
    s.inTerms = plus(s.inTerms, t.amount);
    s.earned = plus(s.earned, f.earnedNet);
    s.atMaturity = plus(s.atMaturity, f.atMaturityNet);
    totals.set(ccy, s);
    if (f.state !== 'due' && (!next || f.due < next.date)) next = { date: f.due, days: f.daysLeft, t };
  }
  const over = [...insured.values()].filter((e) => e.over);
  const pastDue = calendar(terms, today, BASE, matched, 1).overdue.filter((i) => daysBetween(i.date, today) > settings.lateAfterDays);
  const nextLabel = next && ((insField && next.t.fields?.[insField.id]) || templateName(next.t));
  const onRecord = (t: Term, p: Payment) => {
    const ccy = byId.get(t.accountId)?.currency ?? '';
    const label = (insField && t.fields?.[insField.id]) ? `, ${t.fields[insField.id]}` : '';
    record.mutate({ term: rawOf(t), date: p.date, currency: ccy, label: `Term deposit interest${label}`, settings, today });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <SummaryCards totals={totals} />
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-muted-foreground text-sm font-normal">Next maturity</CardTitle></CardHeader>
          <CardContent>
            {next ? (
              <>
                <div className="text-lg font-semibold md:text-xl">{next.date}</div>
                <div className="text-muted-foreground truncate text-xs">in {next.days} days · {nextLabel}</div>
              </>
            ) : <div className="text-muted-foreground text-sm">None running</div>}
          </CardContent>
        </Card>
      </div>

      {over.length > 0 && (
        <Card className="border-warning">
          <CardContent className="p-4 text-sm">
            Above the deposit insurance limit per {insField?.label.toLowerCase() ?? 'bank'}:{' '}
            {over.map((e) => `${e.value} ${Math.round(e.exposure).toLocaleString()} of ${e.limit.toLocaleString()} ${e.currency}`).join('; ')}.
          </CardContent>
        </Card>
      )}

      {view === 'table' && pastDue.length > 0 && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm">
            {pastDue.length === 1 ? 'A payment is' : `${pastDue.length} payments are`} past due with no interest recorded:{' '}
            {pastDue.map((i) => `${(insField && i.term.fields?.[insField.id]) || templateName(i.term)} ${i.date} (${i.interest.toLocaleString()} ${byId.get(i.term.accountId)?.currency ?? ''})`).join('; ')}.{' '}
            <span className="text-muted-foreground">Check the bank paid it{settings.recordInterest ? ', or record it from the term’s menu' : ''}.</span>
          </CardContent>
        </Card>
      )}

      {view === 'liquidity' ? (
        <LiquidityView terms={terms} accounts={byId} balances={balances} today={today} base={BASE} matched={matched} inflation={settings.inflation} cashReserves={settings.cashReserves} onSetInflation={onSettings} focusPlanner={plannerTick}
          fields={settings.fields} templateName={templateName} />
      ) : (
        [...new Set(terms.map((t) => t.accountId))].map((accountId) => {
          const acct = byId.get(accountId);
          const ccy = acct?.currency ?? '';
          const c = cover.get(accountId)!;
          const rows = terms.filter((t) => t.accountId === accountId);
          const fs = rows.map((t) => figures(t, today, BASE));
          const common = {
            terms: rows, currency: ccy, today, base: BASE, matched, lateAfterDays: settings.lateAfterDays, recordInterest: settings.recordInterest,
            recording: record.isPending, ownTemplates: settings.ownTemplates, fields: settings.fields, templateName, onRenew: (t: Term) => setRenewing(rawOf(t)), onEdit: (t: Term) => onEdit(rawOf(t)),
            onDelete: (t: Term) => setDeleting(rawOf(t)), onRecord, onUpgrade: (t: Term) => setUpgrading(rawOf(t)),
            onSimulate: (t: Term) => setSimulating(rawOf(t))
          };
          return (
            <Card key={accountId}>
              <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-base">{acct?.name ?? 'Account not found (archived or deleted)'}</CardTitle>
                <div className="text-sm">
                  <span className="text-muted-foreground">In terms </span>
                  <AmountDisplay value={c.inTerms} currency={ccy} />
                  <span className="text-muted-foreground"> of </span>
                  {c.balanceKnown ? <AmountDisplay value={c.balance} currency={ccy} /> : <span className="text-muted-foreground">balance unavailable</span>}{' '}
                  {c.over ? <Badge variant="destructive-subtle">more than the balance</Badge>
                    : c.balanceKnown ? <Badge variant="success-subtle">fits</Badge> : <Badge variant="warning-subtle">not checked</Badge>}
                </div>
              </CardHeader>
              <CardContent>
                {isMobile ? <TermCards {...common} /> : <AccountTable {...common} />}
                <div className="text-muted-foreground mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm tabular-nums">
                  <span>Earned so far <AmountDisplay value={total(fs.map((f) => f.earnedNet))} currency={ccy} className="text-foreground" /></span>
                  <span>At maturity <AmountDisplay value={total(fs.map((f) => f.atMaturityNet))} currency={ccy} className="text-foreground" /></span>
                </div>
              </CardContent>
            </Card>
          );
        })
      )}

      <p className="text-muted-foreground text-xs">
        Interest here is a forecast by each term’s rules. Net worth counts it only once the bank’s interest is in Wealthfolio as an Interest
        activity; a due term then shows it as paid.
      </p>

      <RenewDialog term={renewing}
        paid={renewing ? matched.get(`${renewing.id}|${figures(renewing, today, rulesFor(renewing, settings)).due}`)?.amount : undefined}
      expected={renewing ? schedule(renewing, rulesFor(renewing, settings)).at(-1)!.net : 0} currency={renewing ? byId.get(renewing.accountId)?.currency ?? '' : ''} today={today}
        onClose={() => setRenewing(undefined)}
      onDone={(n) => save.mutate(rawAll.map((x) => (x.id === n.id ? n : x)))}
      renewWith={(mode, rate, months, p) => renew(renewing!, mode, rulesFor(renewing!, settings), { rate, months, paid: p, rule: ruleRefOf(renewing!, settings) })} />

      {simulating && (
        <WithdrawDialog term={simulating} rules={rulesFor(simulating, settings)} today={today} name={templateName(simulating)}
          currency={byId.get(simulating.accountId)?.currency ?? 'XXX'} onClose={() => setSimulating(undefined)} />
      )}

      {upgrading && (
        <UpgradeDialog term={upgrading} own={settings.ownTemplates} today={today} currency={byId.get(upgrading.accountId)?.currency ?? 'XXX'} name={templateName(upgrading)}
          onClose={() => setUpgrading(undefined)}
          onConfirm={() => { save.mutate(raw.map((x) => (x.id === upgrading.id ? upgradeRule(x, settings.ownTemplates) : x))); setUpgrading(undefined); }} />
      )}

      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this term?</DialogTitle>
            <DialogDescription>
              {deleting && `${(insField && deleting.fields?.[insField.id]) ? `${deleting.fields[insField.id]}, ` : ''}${deleting.amount.toLocaleString()} from ${deleting.start}. `}
              Only the add-on’s record goes; your accounts and activities are not touched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { save.mutate(raw.filter((x) => x.id !== deleting!.id)); setDeleting(undefined); }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

