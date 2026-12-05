// The contract between Fructus and a host application (Wealthfolio, Actual Budget, Ghostfolio, …).
//
// An adapter reads the host's accounts and interest transactions, and can create one kind of thing: an interest
// transaction for a payable InterestEvent. The contract has no method to update or delete a transaction, move money
// between accounts, or set a balance, so no caller can ask for one. Hosts differ, so each adapter says what it can do.
import { canPost, recordOf, transactionIdOf, type InterestEvent, type PostingRecord } from './posting.ts';

export interface HostCapabilities {
  readAccounts: boolean;
  readTransactions: boolean;
  createInterestTransactions: boolean;
  /** Can keep the add-on's own data (deposits, posting log). */
  storeData: boolean;
  /** Keeps a reference (metadata) on a transaction, so a posted event can be recognised later. */
  transactionReferences: boolean;
  /** Takes the transaction id from the caller, so posting the same event twice can't make two transactions. */
  clientTransactionIds: boolean;
}

export interface HostAccount {
  id: string;
  name: string;
  currency: string;
}

/** An interest (income) transaction as the host has it. */
export interface HostInterestTransaction {
  id: string;
  accountId: string;
  date: string;
  /** Decimal string. */
  amount: string;
  /** The InterestEvent key, when the host kept the reference. */
  eventKey?: string;
}

export interface InterestTransactionInput {
  accountId: string;
  event: InterestEvent;
  /** The id to create it with, when the host takes ids from the caller. */
  transactionId?: string;
  /** A short description for the host's transaction list. */
  description: string;
}

export interface FinancialHostAdapter {
  readonly host: string;
  readonly capabilities: HostCapabilities;
  getAccounts(): Promise<HostAccount[]>;
  getInterestTransactions(accountIds: string[]): Promise<HostInterestTransaction[]>;
  /** Creates one interest transaction and returns its id. */
  createInterestTransaction(input: InterestTransactionInput): Promise<{ id: string }>;
}

export class PostingError extends Error {
  readonly reason: string;
  constructor(message: string, reason: string) {
    super(message);
    this.reason = reason;
    this.name = 'PostingError';
  }
}

/**
 * Posts one payable interest event, once. Refuses an event that isn't payable or is in `posted` already. Before
 * creating, it looks in the host for a transaction already made for this event (by reference or by id) and adopts it
 * instead of creating another. Returns the record to add to the posting log.
 */
export async function postInterest(
  adapter: FinancialHostAdapter,
  input: { accountId: string; event: InterestEvent; description: string; today: string; now: string },
  posted: Iterable<{ key: string }>
): Promise<PostingRecord> {
  const { accountId, event, description, today, now } = input;
  if (!adapter.capabilities.createInterestTransactions) throw new PostingError(`${adapter.host} can't take interest transactions.`, 'unsupported');
  const check = canPost(event, posted, today);
  if (!check.ok) throw new PostingError(check.message, check.reason);
  const transactionId = adapter.capabilities.clientTransactionIds ? transactionIdOf(event.key) : undefined;
  if (adapter.capabilities.readTransactions) {
    const existing = (await adapter.getInterestTransactions([accountId]))
      .find((t) => t.eventKey === event.key || (transactionId !== undefined && t.id === transactionId));
    if (existing) return recordOf(event, existing.id, now, true);
  }
  const { id } = await adapter.createInterestTransaction({ accountId, event, transactionId, description });
  return recordOf(event, id, now);
}
