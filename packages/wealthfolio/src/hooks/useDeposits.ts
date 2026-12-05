import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AddonContext } from '@wealthfolio/addon-sdk';
import { interestEvents, postInterest, type PostingRecord } from '@fructus/engine';
import { toDeposit, type Term } from '../lib/engine.ts';
import type { Paid } from '../lib/matching.ts';
import { parsePostings, POSTINGS, wealthfolioHost } from '../lib/host.ts';
import { load, ruleRefOf, rulesFor, type Settings } from '../lib/settings.ts';

const TERMS = 'terms';
const SETTINGS = 'settings';
const KEY = ['term-deposits'] as const;

export interface Account {
  id: string;
  name: string;
  currency: string;
}

export interface DepositsData {
  accounts: Account[];
  balances: Map<string, number>;
  paid: Paid[];
  terms: Term[];
  settings: Settings;
  /** Interest the add-on posted (the posting log), so nothing is posted twice. */
  postings: PostingRecord[];
  baseCurrency?: string;
  /** Nothing stored yet: show the first-visit card. */
  first: boolean;
}

/**
 * Cash accounts, their balances, every INTEREST activity on them, and the add-on's own terms and settings (upgraded
 * from 0.1 and saved back once). The base currency only guesses the country on a first visit.
 */
export function useDeposits(ctx: AddonContext) {
  return useQuery({
    queryKey: [...KEY, 'data'],
    queryFn: async (): Promise<DepositsData> => {
      const wf = wealthfolioHost(ctx.api);
      const accounts = await wf.getAccounts();
      const ids = accounts.map((a) => a.id);
      const vals = ids.length ? await ctx.api.portfolio.getLatestValuations(ids) : [];
      const balances = new Map(vals.map((v) => [v.accountId, Number(v.totalValue)]));
      const paid: Paid[] = (ids.length ? await wf.getInterestTransactions(ids) : [])
        .map((a) => ({ id: a.id, accountId: a.accountId, date: a.date, amount: Number(a.amount) }));
      const [termsJson, settingsJson, postingsJson, host] = await Promise.all([
        ctx.api.storage.get(TERMS), ctx.api.storage.get(SETTINGS), ctx.api.storage.get(POSTINGS), ctx.api.settings.get().catch(() => undefined)
      ]);
      const baseCurrency = host?.baseCurrency;
      const l = load(settingsJson, termsJson, baseCurrency);
      if (l.upgraded) {
        await ctx.api.storage.set(SETTINGS, JSON.stringify(l.settings));
        await ctx.api.storage.set(TERMS, JSON.stringify(l.terms));
      }
      return { accounts, balances, paid, terms: l.terms, settings: l.settings, postings: parsePostings(postingsJson), baseCurrency, first: l.first };
    }
  });
}

/** Saves a file through Wealthfolio's save dialog (a download on the web). */
export function useSaveFile(ctx: AddonContext) {
  return useMutation({
    mutationFn: ({ content, name }: { content: string; name: string }) => ctx.api.files.openSaveDialog(content, name),
    onError: (e) => ctx.api.toast.error(`Could not save the file: ${(e as Error).message}`)
  });
}

export function useSaveTerms(ctx: AddonContext) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (terms: Term[]) => ctx.api.storage.set(TERMS, sized(JSON.stringify(terms))),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => ctx.api.toast.error(`Could not save: ${(e as Error).message}`)
  });
}

export function useSaveSettings(ctx: AddonContext) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: Settings) => ctx.api.storage.set(SETTINGS, JSON.stringify(s)),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => ctx.api.toast.error(`Could not save: ${(e as Error).message}`)
  });
}

// Add-on storage keeps each value under about 250 KB (it syncs across paired devices). Refuse clearly before that.
const MAX_STORED = 240_000;
function sized(json: string): string {
  if (json.length > MAX_STORED) throw new Error('too many terms for one storage value; delete old ones or export them to CSV first');
  return json;
}

/**
 * Posts one due interest payment as an INTEREST activity: the amount before tax, the tax withheld as its tax, created
 * with an id made from the term and the payment date, and logged, so the same payment is never posted twice. Only
 * when you press Record (opt-in in settings); never for interest that isn't due.
 */
export function useRecordInterest(ctx: AddonContext) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { term: Term; date: string; currency: string; label: string; settings: Settings; today: string }) => {
      const postings = parsePostings(await ctx.api.storage.get(POSTINGS));
      const event = interestEvents(toDeposit(p.term, p.currency), rulesFor(p.term, p.settings), ruleRefOf(p.term, p.settings)).find((e) => e.date === p.date);
      if (!event) throw new Error(`no interest payment on ${p.date}`);
      const rec = await postInterest(wealthfolioHost(ctx.api), { accountId: p.term.accountId, event, description: p.label, today: p.today, now: new Date().toISOString() }, postings);
      await ctx.api.storage.set(POSTINGS, sized(JSON.stringify([...postings, rec])));
      return rec;
    },
    onSuccess: (rec) => {
      ctx.api.toast.success(rec.adopted ? 'Interest was recorded already: found it' : 'Interest recorded');
      qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => ctx.api.toast.error(`Could not record: ${(e as Error).message}`)
  });
}
