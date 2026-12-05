// Posting interest to a host application: the one thing Fructus may write, and only on request.
//
// An InterestEvent is one interest payment the contract makes. Posting it creates a single income transaction in the
// host. Only an event that is payable (its date has come) may be posted, only once, and only by an explicit call:
// calculating, previewing, expected and accrued interest never post anything. A penalty is never an event.
import { uuidFromName } from './hash.ts';
import { type Decimal } from './decimal.ts';
import { schedule, type Deposit } from './interest.ts';
import type { Rules } from './rules.ts';

export interface InterestEvent {
  /** Stable across runs and devices: the same payment always has the same key. */
  key: string;
  depositId: string;
  /** The period paid: from (exclusive) to `date` (inclusive). */
  periodFrom: string;
  date: string;
  gross: Decimal;
  tax: Decimal;
  net: Decimal;
  currency: string;
  /** The rule (id and version) the amounts were calculated with, when known. */
  rule?: { id: string; version: number };
  /** The payment at maturity. */
  final: boolean;
}

/** What is kept of a posted event, so it can't be posted again and can be traced to its calculation. */
export interface PostingRecord {
  key: string;
  depositId: string;
  periodFrom: string;
  date: string;
  gross: string;
  tax: string;
  net: string;
  currency: string;
  rule?: { id: string; version: number };
  /** The transaction the host created. */
  hostTransactionId: string;
  /** When it was posted (ISO time). */
  postedAt: string;
  /** Found already in the host (posted before, or from another device), not created this time. */
  adopted?: boolean;
}

export const postingKey = (depositId: string, date: string) => `${depositId}:${date}`;

/** The id a host transaction for this event gets where the host takes ids from the caller. */
export const transactionIdOf = (key: string) => uuidFromName(`interest:${key}`);

/** Every interest payment of a deposit as an event that could be posted once it is due. */
export function interestEvents(d: Deposit, r: Rules, rule?: { id: string; version: number }): InterestEvent[] {
  return schedule(d, r).map((p) => ({
    key: postingKey(d.id, p.date), depositId: d.id, periodFrom: p.from, date: p.date, gross: p.gross, tax: p.tax, net: p.net,
    currency: d.currency, ...(rule ? { rule: { ...rule } } : {}), final: p.final
  }));
}

export type PostingRefusal = 'not-payable-yet' | 'already-posted' | 'not-interest' | 'no-currency';
export type PostingCheck = { ok: true } | { ok: false; reason: PostingRefusal; message: string };

/** Whether `event` may be posted on `today`, given what was posted already. */
export function canPost(event: InterestEvent, posted: Iterable<{ key: string }>, today: string): PostingCheck {
  if (event.date > today) return { ok: false, reason: 'not-payable-yet', message: `Interest for ${event.date} is not payable yet: it is a projection.` };
  if (!event.gross.isPositive() || event.gross.isZero()) return { ok: false, reason: 'not-interest', message: 'Only interest above 0 is posted.' };
  if (!/^[A-Z]{3}$/.test(event.currency) || event.currency === 'XXX') return { ok: false, reason: 'no-currency', message: 'The account’s currency is needed to post interest.' };
  for (const p of posted) if (p.key === event.key) return { ok: false, reason: 'already-posted', message: `Interest for ${event.date} was posted already.` };
  return { ok: true };
}

export function recordOf(event: InterestEvent, hostTransactionId: string, postedAt: string, adopted = false): PostingRecord {
  return {
    key: event.key, depositId: event.depositId, periodFrom: event.periodFrom, date: event.date,
    gross: event.gross.toString(), tax: event.tax.toString(), net: event.net.toString(), currency: event.currency,
    ...(event.rule ? { rule: { ...event.rule } } : {}), hostTransactionId, postedAt, ...(adopted ? { adopted: true } : {})
  };
}
