// Local preview: the real page and UI kit against a fake host (in-memory storage, made-up accounts). `npm run preview`.
// Stored data starts in 0.1's format, to see the upgrade. ?empty: a first visit (base currency from ?ccy=, VND by
// default). ?dark: the dark theme.
import './styles/globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AddonContext } from '@wealthfolio/addon-sdk';
import { createRoot } from 'react-dom/client';
import { findRule, rulesOfDefinition } from '@fructus/engine';
import { DepositsPage } from '../src/pages/DepositsPage.tsx';

const params = new URLSearchParams(location.search);
if (params.has('dark')) document.documentElement.classList.add('dark');
const store = new Map<string, string>();
if (!params.has('empty')) {
  store.set('settings', JSON.stringify({ preset: 'VN', rules: {}, lateAfterDays: 7, recordInterest: true }));
  const vnd = [['2026-03-15', 12, 2e7, 6.8], ['2026-07-01', 6, 1.5e7, 5.9], ['2026-09-20', 12, 2.5e7, 7.1], ['2026-11-02', 18, 3e7, 7.5]] as const;
  store.set('terms', JSON.stringify([
    ...vnd.map(([start, months, amount, rate], i) => ({ id: `demo-${i}`, accountId: 'savings', bank: i % 2 ? 'Bank B' : 'Bank A', amount, rate, start, months, history: [] })),
    { id: 'demo-old', accountId: 'savings', bank: 'Bank A', note: 'first one', amount: 5e6, rate: 6, start: '2025-11-20', months: 12, history: [] },
    // Made with version 1 of the Festgeld rule (before "no early withdrawal"): offers "Update rules to v2…".
    { id: 'demo-de1', accountId: 'eur', templateId: 'de-festgeld', fields: { bank: 'Bank D' }, amount: 15_000, rate: 2.6, start: '2026-04-01', months: 12, history: [],
      snapshot: { ruleId: 'de-festgeld', ruleVersion: 1, rules: rulesOfDefinition(findRule('de-festgeld', 1)!) } },
    { id: 'demo-de2', accountId: 'eur', templateId: 'de-festgeld', fields: { bank: 'Bank E' }, amount: 10_000, rate: 2.7, start: '2026-04-15', months: 12, history: [] },
    { id: 'demo-due', accountId: 'cash', bank: 'Bank B', note: 'due, interest not recorded', amount: 1e7, rate: 5, start: '2025-11-25', months: 12, history: [] },
    { id: 'demo-usd', accountId: 'usd', bank: 'Bank C', amount: 20_000, rate: 4.5, start: '2026-08-01', months: 12, rules: { compounding: 'daily', early: { kind: 'penaltyMonths', months: 3 } }, history: [] }
  ]));
}
const log = (...a: unknown[]) => console.log('[fake host]', ...a);
const interest: { id: string; accountId: string; date: string; amount: string; metadata?: unknown }[] = [
  { id: 'i1', accountId: 'savings', date: '2026-11-19T17:00:00Z', amount: '300000' }
];
const client = new QueryClient();
const ctx = {
  api: {
    accounts: { getAll: async () => [
      { id: 'savings', name: 'Savings', accountType: 'CASH', currency: 'VND', isArchived: false },
      { id: 'cash', name: 'Everyday', accountType: 'CASH', currency: 'VND', isArchived: false },
      { id: 'usd', name: 'Dollar savings', accountType: 'CASH', currency: 'USD', isArchived: false },
      { id: 'eur', name: 'Tagesgeld', accountType: 'CASH', currency: 'EUR', isArchived: false },
      { id: 'broker', name: 'Broker', accountType: 'SECURITIES', currency: 'USD', isArchived: false }
    ] },
    portfolio: { getLatestValuations: async () => [
      { accountId: 'savings', totalValue: 100_000_000 }, { accountId: 'cash', totalValue: 12_000_000 }, { accountId: 'usd', totalValue: 25_000 }, { accountId: 'eur', totalValue: 40_000 }
    ] },
    activities: {
      search: async () => ({ data: interest, meta: { totalRowCount: interest.length } }),
      create: async (a: { id?: string; accountId: string; activityDate: string; amount: string; metadata?: unknown }) => {
        log('activities.create', a);
        if (interest.some((x) => x.id === a.id)) throw new Error('UNIQUE constraint failed: activities.id');
        const made = { id: a.id ?? crypto.randomUUID(), accountId: a.accountId, date: a.activityDate, amount: a.amount, metadata: a.metadata };
        interest.push(made);
        return made;
      }
    },
    settings: { get: async () => ({ baseCurrency: params.get('ccy') ?? 'VND' }) },
    files: { openSaveDialog: async (content: string, name: string) => { log('files.openSaveDialog', name, content.length, 'chars'); (window as unknown as { lastFile: unknown }).lastFile = { name, content }; return true; } },
    storage: { get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: string) => { store.set(k, v); log('storage.set', k, v.length, 'chars'); } },
    toast: { success: (m: string) => log('toast', m), error: (m: string) => log('toast error', m) },
    query: { getClient: () => client }
  }
} as unknown as AddonContext;
(window as unknown as { store: unknown }).store = store;
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><DepositsPage ctx={ctx} /></QueryClientProvider>
);
