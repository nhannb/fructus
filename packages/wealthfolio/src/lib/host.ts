// Wealthfolio as a Fructus host. It reads cash accounts and INTEREST activities, and creates an INTEREST activity for
// a payable interest event when you press Record. It has no code that updates or deletes an activity, creates any
// other kind of activity, or touches an account: the manifest doesn't ask for those permissions either.
import type { AddonContext } from '@wealthfolio/addon-sdk';
import { dayOf, type FinancialHostAdapter, type HostAccount, type HostInterestTransaction, type InterestTransactionInput, type PostingRecord } from '@fructus/engine';

/** The posting log's key in add-on storage. */
export const POSTINGS = 'postings';

/** The subset of the add-on API the adapter uses, so tests can stand in for Wealthfolio. */
export type HostApi = Pick<AddonContext['api'], 'accounts' | 'activities'>;

export function wealthfolioHost(api: HostApi): FinancialHostAdapter {
  return {
    host: 'Wealthfolio',
    capabilities: {
      readAccounts: true, readTransactions: true, createInterestTransactions: true, storeData: true,
      transactionReferences: true, clientTransactionIds: true
    },
    async getAccounts(): Promise<HostAccount[]> {
      const all = await api.accounts.getAll();
      return all.filter((a) => a.accountType === 'CASH' && !a.isArchived).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
    },
    async getInterestTransactions(accountIds: string[]): Promise<HostInterestTransaction[]> {
      const out: HostInterestTransaction[] = [];
      for (let page = 0; accountIds.length; page++) {
        const r = await api.activities.search(page, 500, { accountIds, activityTypes: ['INTEREST'] }, '', { id: 'date', desc: true });
        for (const a of r.data ?? []) {
          const meta = (a as { metadata?: { fructus?: { key?: unknown } } }).metadata;
          const key = typeof meta?.fructus?.key === 'string' ? meta.fructus.key : undefined;
          out.push({ id: a.id, accountId: a.accountId, date: dayOf(a.date as unknown as string), amount: String(a.amount), ...(key ? { eventKey: key } : {}) });
        }
        if (!r.data?.length || out.length >= (r.meta?.totalRowCount ?? 0)) break;
      }
      return out;
    },
    async createInterestTransaction({ accountId, event, transactionId, description }: InterestTransactionInput) {
      const created = await api.activities.create({
        ...(transactionId ? { id: transactionId } : {}),
        accountId,
        activityType: 'INTEREST',
        activityDate: event.date,
        amount: event.gross.toString(),
        tax: event.tax.isZero() ? undefined : event.tax.toString(),
        currency: event.currency,
        comment: description,
        metadata: {
          fructus: { key: event.key, depositId: event.depositId, periodFrom: event.periodFrom, periodTo: event.date, rule: event.rule ?? null }
        }
      });
      return { id: created.id };
    }
  };
}

/** The posting log as stored; anything unreadable is dropped (it is a guard, not the record of truth). */
export function parsePostings(json: string | null): PostingRecord[] {
  try {
    const x = json ? JSON.parse(json) : [];
    return Array.isArray(x) ? x.filter((p) => p && typeof p.key === 'string' && typeof p.hostTransactionId === 'string') : [];
  } catch {
    return [];
  }
}
