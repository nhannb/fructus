// The rules a deposit's interest follows. Plain data, so they can be stored with a deposit (a snapshot) and later be
// written as JSON rule files.
import type { Rounding } from './decimal.ts';

/** 'simple': no compounding. Otherwise interest compounds this many times a year (daily = 365). */
export type Compounding = 'simple' | 'daily' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';
/** See daycount.ts for the exact definitions. */
export type DayCount = 'act365' | 'act360' | '30/360';
/** When interest is paid out: once at maturity, or every period (the last may be short). */
export type Payout = 'maturity' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';

/** What an early withdrawal pays in interest. */
export type EarlyRule =
  | { kind: 'demand'; rate: number } // the demand (non-term) rate % for the time held
  | { kind: 'fraction'; pct: number } // a share % of the interest earned so far
  // The interest earned less N months' interest (may cut into principal). `byTerm`: N by the term's length, the first
  // step whose `upToMonths` covers it (US CDs: 3 months' interest up to a year, 6 up to 3 years, 12 beyond).
  | { kind: 'penaltyMonths'; months: number; byTerm?: { upToMonths: number; months: number }[] }
  | { kind: 'ratePenalty'; points: number } // the contract rate less N points, simple, for the time held (India)
  // A share of the contract rate, simple, for the time held, by how long it was held: in whole months (`by: 'months'`,
  // Japan, Korea) or in % of the term (`by: 'share'`, Australia). The last step whose `from` it reached applies; before
  // the first, the `floorRate` % (the demand rate).
  | { kind: 'tiered'; by: 'months' | 'share'; steps: { from: number; keepPct: number }[]; floorRate: number }
  | { kind: 'none' }; // no interest

/**
 * An early-withdrawal rule as the engine evaluates it. `demand` and `none` are shorthand in the rule language, kept
 * because they are what most banks' contracts say; the engine reads them as `tiered` with no steps (the demand rate,
 * or 0, whatever the time held), so the calculation has one path for every rate-for-the-time-held rule.
 */
export type ResolvedEarlyRule = Exclude<EarlyRule, { kind: 'demand' } | { kind: 'none' }>;

/** The early-withdrawal rule with its shorthand expanded: `demand` and `none` become `tiered` with no steps. */
export function resolveEarly(e: EarlyRule): ResolvedEarlyRule {
  if (e.kind === 'demand') return { kind: 'tiered', by: 'months', floorRate: e.rate, steps: [] };
  if (e.kind === 'none') return { kind: 'tiered', by: 'months', floorRate: 0, steps: [] };
  return e;
}

export interface Rules {
  compounding: Compounding;
  dayCount: DayCount;
  payout: Payout;
  /** Tax withheld at source, % of the gross interest of each payment. */
  taxPct: number;
  early: EarlyRule;
  /** How each payment's interest is rounded. Default: whole units, half up. */
  rounding?: Rounding;
  /** Whether the money can be taken out before maturity at all. Default: allowed, no notice. */
  access?: Access;
  /**
   * Charges for withdrawing early, in money, on top of what happens to the interest. Reported apart from interest:
   * never netted into it, never a negative interest payment.
   */
  penalties?: Penalty[];
}

/**
 * A contractual charge for withdrawing before maturity. `basis` says what it is worked out on:
 *   fixed            an amount in the deposit's currency
 *   withdrawn-pct    a % of the amount withdrawn
 *   annualized-bps   basis points a year of the amount withdrawn, for the time left to maturity (Actual/365):
 *                    a simple form of break costs
 * `untilMonths`: applies only when withdrawn before this many whole months held. `label`: the contract's word for it.
 */
export type Penalty =
  | { basis: 'fixed'; amount: string; untilMonths?: number; label?: string }
  | { basis: 'withdrawn-pct'; pct: number; untilMonths?: number; label?: string }
  | { basis: 'annualized-bps'; bps: number; untilMonths?: number; label?: string };

/**
 * Taking money out before maturity. `not-allowed`: the money is locked until maturity (UK fixed-rate bonds, German
 * Festgeld). `noticeDays`: how long a withdrawal takes to be paid out.
 */
export interface Access {
  early: 'allowed' | 'not-allowed';
  noticeDays?: number;
  /** No withdrawal at all before this many days held. */
  minHoldingDays?: number;
  /** Taking out part of the money. Absent: only the whole deposit can be withdrawn. */
  partial?: {
    /** The smallest amount one withdrawal may take. */
    minAmount?: string;
    /** What must stay in the deposit after it. */
    minRemaining?: string;
    /** Withdrawals in multiples of this. */
    increment?: string;
  };
}

export const DEFAULT_ACCESS: Access = { early: 'allowed', noticeDays: 0 };
export const accessOf = (r: Rules): Access => ({ ...DEFAULT_ACCESS, ...(r.access ?? {}) });

export const DEFAULT_ROUNDING: Rounding = { decimals: 0, mode: 'half-up' };

export const PER_YEAR: Record<Exclude<Compounding, 'simple'>, number> = { daily: 365, monthly: 12, quarterly: 4, semiannual: 2, annual: 1 };
export const PAYOUT_MONTHS: Record<Exclude<Payout, 'maturity'>, number> = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12 };

/** `base` with `override`'s keys on top (a deposit's own rules over its template's). */
export const mergeRules = (base: Rules, override?: Partial<Rules>): Rules => ({ ...base, ...(override ?? {}) });

export const roundingOf = (r: Rules): Rounding => r.rounding ?? DEFAULT_ROUNDING;
