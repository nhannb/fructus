// The add-on's side of the interest engine. The maths is @fructus/engine (exact decimals, no host in it); this file
// maps the add-on's stored terms onto it and gives the UI plain numbers. Amounts are rounded by the engine (to the
// rule's decimals) before they become numbers here, and sums of them go through `total`, so no precision is lost.
//
// Interest here is a projection. What the bank really paid is an INTEREST activity in Wealthfolio, which the add-on
// matches to the payment it expected (matching.ts).
import {
  apy as apyD, calculate, checkDeposit, dec, DepositError, interestBetween as interestD, isDate, maturityOf, mergeRules, sum,
  schedule as scheduleD, yearFraction as yearFractionD, type CalculationResult, type DayCount, type Deposit, type RuleSnapshot, type Rules
} from '@fructus/engine';

export { monthsHeld } from '@fructus/engine';
export type { Compounding, DayCount, EarlyRule, Payout, Rules } from '@fructus/engine';

/**
 * A child term as stored: money added to a term during its period (a top-up). It keeps only what makes it a child (its
 * id, the day the money was added, the amount) and what it overrides (its rate, your fields). Everything else is its
 * parent's, inherited implicitly: `childTerm` builds the full term from the parent each time one is needed, so a child
 * can never disagree with its parent. It earns from its own day and matures with the parent.
 */
export type ChildTerm = Pick<Term, 'id' | 'start' | 'amount'> & Partial<Pick<Term, 'rate' | 'fields'>>;

/**
 * A withdrawal as stored: principal taken out of a term during its period, on its day. It takes from the amount and
 * each top-up already in, in proportion; the part taken out is settled that day by the term's early-withdrawal rule.
 */
export interface WithdrawalRecord {
  id: string;
  date: string;
  amount: number;
}

/** A child term in full: the parent's account, template and rules, its own day, amount and rate, and the parent's maturity. */
export type ChildTermView = Omit<Term, 'months' | 'children' | 'withdrawals' | 'history'> & {
  /** The parent term's id. */
  parentId: string;
  /** The day it matures: the parent's maturity. */
  due: string;
};

export interface HistoryEntry {
  start: string;
  months: number;
  /** The period's original amount; its top-ups are apart. */
  amount: number;
  rate: number;
  /** Money added during the period. */
  children?: ChildTerm[];
  /** Money taken out during the period. */
  withdrawals?: WithdrawalRecord[];
  paid: number | null;
  /** What went into the next period: the interest paid ('actual'), the interest expected ('estimated'), or none. */
  rolloverBasis?: 'actual' | 'estimated' | 'none';
  /** The interest added to the next period's principal (0 when only the principal was renewed). */
  rolledOverInterest?: number;
  /** The rules this period was calculated with, and the template rule they came from, if any. */
  rules?: Rules;
  rule?: { id: string; version: number };
}

/** A term as the add-on stores it (add-on storage, key `terms`). */
export interface Term {
  id: string;
  accountId: string;
  amount: number;
  /** Nominal yearly rate, %. */
  rate: number;
  start: string;
  months: number;
  /** A template id, or 'custom' for rules of its own (settings.ts). */
  templateId?: string;
  /** The term's rules: its own when Custom; filled in from its template before the engine sees it. */
  rules?: Partial<Rules>;
  /** Your fields (Bank, Note, …) by field id. */
  fields?: Record<string, string>;
  /** Money added during the current period, by date. */
  children?: ChildTerm[];
  /** Money taken out during the current period, by date. */
  withdrawals?: WithdrawalRecord[];
  history?: HistoryEntry[];
  /** Closed terms are archived and excluded from active calculations. */
  closedAt?: string;
  /** Final interest shown when the term was closed; actual if matched, otherwise estimated. */
  closedInterest?: number;
  closedInterestBasis?: 'actual' | 'estimated';
  /**
   * For a built-in template: the engine rule version and rules the term was made with. A later version of the rule
   * doesn't change the term's figures; moving to it is a choice (settings.ts).
   */
  snapshot?: RuleSnapshot;
}

export interface Payment {
  termId: string;
  accountId: string;
  date: string;
  gross: number;
  net: number;
  final: boolean;
}

export const rulesOf = (t: Term, base: Rules): Rules => mergeRules(base, t.rules);

/**
 * The exact sum of amounts the UI holds as numbers. Each amount is already rounded (whole units or cents), but adding
 * binary floating-point numbers can still drift (0.1 + 0.2 ≠ 0.3); the sum is done in decimal and converted once.
 */
export const total = (xs: Iterable<number | string>): number => sum([...xs].map(String)).toNumber();
/** a + b in decimal. */
export const plus = (a: number | string, b: number | string): number => dec(String(a)).plus(dec(String(b))).toNumber();

/** The engine's view of a term. The currency is the account's; XXX ("no currency") where the caller has none. */
export const toDeposit = (t: Term, currency = 'XXX'): Deposit => ({
  id: t.id, principal: t.amount, ratePct: t.rate, start: t.start, months: t.months, currency,
  ...(t.children?.length ? { topUps: t.children.map((u) => ({ start: u.start, principal: u.amount, ...(u.rate === undefined ? {} : { ratePct: u.rate }) })) } : {}),
  ...(t.withdrawals?.length ? { withdrawals: t.withdrawals.map((w) => ({ date: w.date, principal: w.amount })) } : {})
});

/** The term's principal: its amount and every top-up. */
/** A child term in full, built from its parent: whatever the child doesn't set is the parent's. */
export function childTerm(parent: Term, c: ChildTerm): ChildTermView {
  const { months: _m, children: _c, withdrawals: _w, history: _h, ...inherited } = parent;
  return {
    ...inherited, id: c.id, start: c.start, amount: c.amount, rate: c.rate ?? parent.rate,
    fields: { ...parent.fields, ...c.fields }, parentId: parent.id, due: dueOf(parent)
  };
}

/** The term's principal: its amount and every top-up, less every withdrawal (what stays in to maturity). */
export const principalOf = (t: Pick<Term, 'amount' | 'children' | 'withdrawals'>): number =>
  sum([String(t.amount), ...(t.children ?? []).map((u) => String(u.amount))]).minus(sum((t.withdrawals ?? []).map((w) => String(w.amount)))).toNumber();

/** A top-up from the form, or why it is refused: an amount above 0, a day inside the term, a rate (blank: the term's). */
export function parseChild(t: Term, input: { amount?: string; start?: string; rate?: string }, id: string):
  { child: ChildTerm; errors?: undefined } | { errors: string[]; child?: undefined } {
  const amount = Number(String(input.amount ?? '').replace(/[,\s_]/g, '') || NaN);
  const rateText = String(input.rate ?? '').trim().replace(',', '.');
  const rate = rateText === '' ? undefined : Number(rateText);
  const due = dueOf(t);
  const errors: string[] = [];
  if (!(amount > 0)) errors.push('Amount: a number above 0.');
  if (!isDate(input.start)) errors.push('Date: a date.');
  else if (!(input.start! > t.start && input.start! < due)) errors.push(`Date: after the term's start (${t.start}) and before its maturity (${due}).`);
  if (rate !== undefined && !(rate >= 0 && rate < 100)) errors.push('Rate: a yearly % from 0 to 100, or blank for the term\'s.');
  if (errors.length) return { errors };
  return { child: { id, amount, start: input.start!, ...(rate === undefined ? {} : { rate }) } };
}

/** A withdrawal from the form, or why it is refused: an amount above 0 and a day inside the term. */
export function parseWithdrawal(t: Term, input: { amount?: string; date?: string }, id: string):
  { withdrawal: WithdrawalRecord; errors?: undefined } | { errors: string[]; withdrawal?: undefined } {
  const amount = Number(String(input.amount ?? '').replace(/[,\s_]/g, '') || NaN);
  const due = dueOf(t);
  const errors: string[] = [];
  if (!(amount > 0)) errors.push('Amount: a number above 0.');
  if (!isDate(input.date)) errors.push('Date: a date.');
  else if (!(input.date! > t.start && input.date! < due)) errors.push(`Date: after the term's start (${t.start}) and before its maturity (${due}).`);
  if (errors.length) return { errors };
  return { withdrawal: { id, amount, date: input.date! } };
}

/** The term with a top-up added (kept in date order) or removed. */
export const withChild = (t: Term, u: ChildTerm): Term =>
  ({ ...t, children: [...(t.children ?? []), u].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)) });
export const withoutChild = (t: Term, id: string): Term => {
  const rest = (t.children ?? []).filter((u) => u.id !== id);
  const { children: _, ...base } = t;
  return rest.length ? { ...base, children: rest } : base;
};

/** The top-ups no longer inside the term (after its start or dates changed): they must be removed or moved first. */
export const childrenOutside = (t: Term): ChildTerm[] => (t.children ?? []).filter((u) => !(u.start > t.start && u.start < dueOf(t)));
/** Why the term's money in and out can't be calculated (the engine's reason), or undefined when it can. */
export function moneyProblem(t: Term): string | undefined {
  try {
    checkDeposit(toDeposit(t));
  } catch (e) {
    if (e instanceof DepositError) return e.message.replace(/^Deposit [^:]*: /, '');
    throw e;
  }
}

/** The withdrawals no longer inside the term (after its start or dates changed). */
export const withdrawalsOutside = (t: Term): WithdrawalRecord[] => (t.withdrawals ?? []).filter((w) => !(w.date > t.start && w.date < dueOf(t)));

export const yearFraction = (a: string, b: string, dc: DayCount): number => yearFractionD(a, b, dc).toNumber();
export const interestBetween = (principal: number, ratePct: number, a: string, b: string, r: Rules): number =>
  interestD(principal, ratePct, a, b, r).toNumber();
export const apy = (ratePct: number, c: Rules['compounding']): number => apyD(ratePct, c).toNumber();
export const dueOf = (t: Term) => maturityOf(t);

/** Every payment the bank owes on a term: one at maturity, or one per payout period (the last may be short). */
export function schedule(t: Term, base: Rules): Payment[] {
  return scheduleD(toDeposit(t), rulesOf(t, base)).map((p) => ({
    termId: t.id, accountId: t.accountId, date: p.date, gross: p.gross.toNumber(), net: p.net.toNumber(), final: p.final
  }));
}

export interface Figures {
  due: string;
  termDays: number;
  daysLeft: number;
  /** Interest earned up to `today`, before tax (paid out already or not). */
  earned: number;
  earnedNet: number;
  /** All the interest of the term, before and after tax. */
  atMaturity: number;
  atMaturityNet: number;
  /** What breaking the term today would pay in interest, after tax (can be below 0 under a months-of-interest penalty). */
  ifBrokenToday: number;
  /**
   * What the recorded withdrawals settled, after tax: in `earnedNet` once their day has come and in `atMaturityNet`.
   * Below 0 when the early-withdrawal rule took back interest. 0 without withdrawals.
   */
  withdrawalsNet: number;
  apy: number;
  state: 'upcoming' | 'running' | 'due';
}

/** The full engine result, with its breakdown and assumptions. */
export const calculation = (t: Term, today: string, base: Rules, currency?: string): CalculationResult =>
  calculate(toDeposit(t, currency), rulesOf(t, base), today);

export function figures(t: Term, today: string, base: Rules): Figures {
  const c = calculation(t, today, base);
  const settled = sum(c.withdrawals.map((w) => w.net));
  const settledBy = sum(c.withdrawals.filter((w) => w.date <= today).map((w) => w.net));
  return {
    due: c.maturity,
    termDays: c.termDays,
    daysLeft: c.daysLeft,
    earned: c.accrued.gross.toNumber(),
    earnedNet: c.accrued.net.plus(settledBy).toNumber(),
    atMaturity: c.expected.gross.toNumber(),
    atMaturityNet: c.expected.net.plus(settled).toNumber(),
    ifBrokenToday: c.earlyWithdrawal.net.toNumber(),
    withdrawalsNet: settled.toNumber(),
    apy: c.apyPct.toNumber(),
    state: c.state === 'matured' ? 'due' : c.state
  };
}

/** The values a field already has, each once (first spelling kept), sorted: suggestions for the form. */
export function fieldValues(terms: Term[], field: string): string[] {
  const seen = new Map<string, string>();
  for (const t of terms) {
    const v = t.fields?.[field]?.trim();
    if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export interface TermInput {
  accountId?: string;
  amount?: string | number;
  rate?: string | number;
  start?: string;
  months?: string | number;
  templateId?: string;
  /** Only for templateId 'custom'. */
  rules?: Rules;
  fields?: Record<string, string>;
}

/** A term from the form, or the reasons it is refused. Blank is never read as 0. Fields are checked by settings.ts. */
export function parseTerm(input: TermInput, accountIds: string[], id: string, history: HistoryEntry[] = []):
  { term: Term; errors?: undefined } | { errors: string[]; term?: undefined } {
  const num = (x: unknown) => (String(x ?? '').trim() === '' ? NaN : Number(x));
  const errors: string[] = [];
  const amount = num(String(input.amount ?? '').replace(/[,\s_]/g, ''));
  const rate = num(String(input.rate ?? '').replace(',', '.'));
  const months = num(input.months);
  if (!input.accountId || !accountIds.includes(input.accountId)) errors.push('Pick an account.');
  if (!(amount > 0)) errors.push('Amount: a number above 0.');
  if (!(rate >= 0 && rate < 100)) errors.push('Rate: a yearly % from 0 to 100.');
  if (!isDate(input.start)) errors.push('Start: a date.');
  if (!(Number.isInteger(months) && months >= 1 && months <= 600)) errors.push('Term: whole months, 1 to 600.');
  if (!input.templateId) errors.push('Pick a template.');
  if (errors.length) return { errors };
  const fields = Object.fromEntries(Object.entries(input.fields ?? {}).map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v));
  const term: Term = { id, accountId: input.accountId!, amount, rate, start: input.start!, months, templateId: input.templateId, fields, history };
  if (input.templateId === 'custom' && input.rules) term.rules = input.rules;
  return { term };
}
