// The add-on's settings and terms as stored (add-on storage keys `settings` and `terms`), and their upgrade from 0.1.
import { isDate, type RuleSnapshot } from '@fructus/engine';
import type { EarlyRule, HistoryEntry, Rules, Term, ChildTerm, WithdrawalRecord } from './engine.ts';
import { available, BUILT_IN, refOf, sameRules, templateOf, type Selection, type Template } from './templates.ts';

export type FieldType = 'text' | 'number' | 'date' | 'choice';

/** A field of your own on every term (Bank and Note to begin with). */
export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  /** For `choice`. */
  options?: string[];
  /** Shown as a column in the table (and on the mobile card's first line, for the first one). */
  column: boolean;
}

export interface Settings {
  version: 2;
  /** The template a new term starts with. */
  defaultTemplate: string;
  /** Which built-in templates your list shows (any mix). */
  selection: Selection;
  /** Templates you made or duplicated. */
  ownTemplates: Template[];
  fields: FieldDef[];
  /** The field whose value the deposit-insurance check groups terms by (Bank). Empty: no check. */
  insuranceField: string;
  /** Unused since the Calendar tab went (the Liquidity timeline has its own span); kept so stored settings read the same. */
  calendarMonths: number;
  /** Days after a payment falls due before it counts as late. */
  lateAfterDays: number;
  /** A button on a due payment that saves it as an Interest activity (for people who do not import interest). */
  recordInterest: boolean;
  /** Inflation you assume, % a year, by currency: for the yield after inflation. Never looked up. */
  inflation?: Record<string, number>;
  /** Amount to keep aside from planner use, per Wealthfolio cash account. */
  cashReserves?: Record<string, number>;
  /** Your deposit-insurance limits per bank, by currency, over the defaults (insurance.ts). Never looked up. */
  insuranceLimits?: Record<string, number>;
  /** Settings shows its deeper sections. */
  advanced: boolean;
  /** Unused since the first-visit card went (it guessed a country); kept so stored settings read the same. */
  onboarded: boolean;
}

export const CUSTOM = 'custom';
export const CALENDAR_MONTHS = [6, 12, 24, 36];

export const DEFAULT_FIELDS: FieldDef[] = [
  { id: 'bank', label: 'Bank', type: 'text', column: true },
  { id: 'note', label: 'Note', type: 'text', column: false }
];

/** Settings for a first visit: every built-in template in the list, Generic the default for new terms. */
export function firstSettings(): Settings {
  return {
    version: 2,
    defaultTemplate: 'generic',
    selection: { templates: [] },
    ownTemplates: [],
    fields: DEFAULT_FIELDS,
    insuranceField: 'bank',
    calendarMonths: 12,
    lateAfterDays: 7,
    recordInterest: false,
    advanced: false,
    onboarded: false
  };
}

/**
 * Built-in templates by country, as test builds of the add-on stored a selection of whole countries
 * (`selection.countries`). Used only to read such settings: templates have no country any more.
 */
const LEGACY_COUNTRY_TEMPLATES: Record<string, string[]> = {
  VN: ['vn-maturity', 'vn-monthly'], JP: ['jp-super-teiki', 'jp-super-teiki-3y'], KR: ['kr-time-deposit'], CN: ['cn-lump-sum', 'cn-large-cd'],
  TW: ['tw-savings-compound', 'tw-savings-payout'], HK: ['hk-time-deposit'], SG: ['sg-fixed-deposit'], US: ['us-cd', 'us-no-penalty-cd'],
  GB: ['gb-fixed-rate-bond'], DE: ['de-festgeld'], AU: ['au-term-deposit'], IN: ['in-fd-cumulative', 'in-fd-payout']
};

/** A selection as stored: template ids, plus whole countries from test builds turned into their templates. */
function selectionOf(countries: string[], templates: string[]): Selection {
  const ids = [...countries.flatMap((c) => LEGACY_COUNTRY_TEMPLATES[c] ?? []), ...templates];
  return { templates: [...new Set(ids)].filter((id) => BUILT_IN.some((t) => t.id === id)) };
}

// 0.1 had one country preset (id, plus rule overrides) instead of templates.
const OLD_PRESETS: Record<string, string> = {
  generic: 'generic', VN: 'vn-maturity', JP: 'jp-super-teiki', KR: 'kr-time-deposit', CN: 'cn-lump-sum', TW: 'tw-savings-compound',
  HK: 'hk-time-deposit', SG: 'sg-fixed-deposit', US: 'us-cd'
};
const OLD_RULES: Record<string, Rules> = {
  generic: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0 } },
  VN: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.1 } },
  JP: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 20.315, early: { kind: 'demand', rate: 0.2 } },
  KR: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 15.4, early: { kind: 'fraction', pct: 50 } },
  CN: { compounding: 'simple', dayCount: '30/360', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.05 } },
  TW: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'fraction', pct: 80 } },
  HK: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'none' } },
  SG: { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'none' } },
  US: { compounding: 'daily', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'penaltyMonths', months: 3 } }
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface Loaded {
  settings: Settings;
  terms: Term[];
  /** Nothing was stored: a first visit. */
  first: boolean;
  /** Stored data was from 0.1 and was upgraded (save it back). */
  upgraded: boolean;
}

/**
 * Settings and terms as stored, upgraded from 0.1 when needed. A 0.1 preset whose rules a built-in still has maps to
 * it; otherwise (changed rules, or a built-in that changed since) the old rules become a template of your own, so no
 * term's figures move. A term with its own rules becomes Custom. Bank and note become fields. Junk is dropped.
 */
export function load(settingsJson: string | null, termsJson: string | null): Loaded {
  const raw = parse(settingsJson);
  const rawTerms = parse(termsJson);
  const first = raw === undefined && (!Array.isArray(rawTerms) || !rawTerms.length);
  let settings: Settings;
  let upgraded = false;
  let oldRules: Rules | undefined;
  if (raw && raw.version === 2) {
    settings = clean(raw);
    upgraded ||= Array.isArray(raw.ownTemplates) && raw.ownTemplates.some((t: unknown) => t && typeof t === 'object' && 'insured' in t);
  }
  else {
    settings = firstSettings();
    if (raw && typeof raw === 'object') {
      upgraded = true;
      const id = typeof raw.preset === 'string' && OLD_RULES[raw.preset] ? raw.preset : 'generic';
      oldRules = { ...OLD_RULES[id], ...(raw.rules && typeof raw.rules === 'object' ? raw.rules : {}) };
      const builtIn = templateOf(OLD_PRESETS[id]);
      if (same(builtIn.rules, oldRules)) settings.defaultTemplate = builtIn.id;
      else {
        const own: Template = { ...builtIn, id: 'own-from-0.1', name: `${builtIn.name} (your 0.1 rules)`, builtIn: false, rules: oldRules! };
        settings.ownTemplates = [own];
        settings.defaultTemplate = own.id;
      }
      if (LEGACY_COUNTRY_TEMPLATES[id]) settings.selection = selectionOf([id], []);
      if (Number.isInteger(raw.lateAfterDays) && raw.lateAfterDays >= 0) settings.lateAfterDays = raw.lateAfterDays;
      settings.recordInterest = raw.recordInterest === true;
      settings.onboarded = true;
    }
  }
  const terms: Term[] = [];
  for (const t of Array.isArray(rawTerms) ? rawTerms : []) {
    const term = cleanTerm(t, settings, oldRules);
    if (term) {
      terms.push(term.term);
      upgraded ||= term.upgraded;
    }
  }
  return { settings, terms, first, upgraded };
}

function parse(json: string | null) {
  try {
    return json ? JSON.parse(json) : undefined;
  } catch {
    return undefined;
  }
}

/** Currency codes to rates from −50 to 100 %; anything else is dropped. */
function cleanInflation(x: unknown): Record<string, number> | undefined {
  if (!x || typeof x !== 'object') return;
  const out = Object.fromEntries(Object.entries(x as Record<string, unknown>)
    .filter(([k, v]) => /^[A-Z]{3}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= -50 && v <= 100));
  return Object.keys(out).length ? (out as Record<string, number>) : undefined;
}

/** Currency codes to limits of 0 or more; anything else is dropped. */
function cleanLimits(x: unknown): Record<string, number> | undefined {
  if (!x || typeof x !== 'object') return;
  const out = Object.fromEntries(Object.entries(x as Record<string, unknown>)
    .filter(([k, v]) => /^[A-Z]{3}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0));
  return Object.keys(out).length ? (out as Record<string, number>) : undefined;
}

/** Account IDs to non-negative cash reserves; zeroes and invalid values are omitted. */
function cleanCashReserves(x: unknown): Record<string, number> | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return;
  const out = Object.fromEntries(Object.entries(x as Record<string, unknown>)
    .filter(([id, v]) => id.length > 0 && typeof v === 'number' && Number.isFinite(v) && v > 0));
  return Object.keys(out).length ? (out as Record<string, number>) : undefined;
}

/**
 * Limits an own template carried before they moved to settings (add-on 0.5 and earlier: `insured` on the template),
 * as settings overrides: a template's figure wins over the default; two templates in one currency, the smaller.
 */
function limitsFromTemplates(templates: unknown[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of templates) {
    const ins = (t as { insured?: { limit?: unknown; currency?: unknown } } | null)?.insured;
    if (!ins || typeof ins.currency !== 'string' || !/^[A-Z]{3}$/.test(ins.currency) || typeof ins.limit !== 'number' || !(ins.limit >= 0)) continue;
    out[ins.currency] = Math.min(out[ins.currency] ?? Infinity, ins.limit);
  }
  return out;
}

/** Stored limits, with any an own template still carries moved in (the stored figure wins). */
function limitsOf(x: Record<string, unknown>): Record<string, number> | undefined {
  const own = { ...limitsFromTemplates(Array.isArray(x.ownTemplates) ? x.ownTemplates : []), ...(cleanLimits(x.insuranceLimits) ?? {}) };
  return Object.keys(own).length ? own : undefined;
}

function clean(x: Record<string, unknown>): Settings {
  const d = firstSettings();
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string') : []);
  const sel = (x.selection ?? {}) as Record<string, unknown>;
  const fields = Array.isArray(x.fields) ? (x.fields as FieldDef[]).filter((f) => f && typeof f.id === 'string' && typeof f.label === 'string') : d.fields;
  return {
    version: 2,
    defaultTemplate: typeof x.defaultTemplate === 'string' ? x.defaultTemplate : d.defaultTemplate,
    selection: selectionOf(arr(sel.countries), arr(sel.templates)),
    // `insured` on a template moved to insuranceLimits (below).
    ownTemplates: Array.isArray(x.ownTemplates)
      ? (x.ownTemplates as (Template & { insured?: unknown })[]).filter((t) => t && typeof t.id === 'string' && t.rules).map(({ insured: _, ...t }) => t)
      : [],
    fields,
    insuranceField: typeof x.insuranceField === 'string' ? x.insuranceField : d.insuranceField,
    calendarMonths: CALENDAR_MONTHS.includes(x.calendarMonths as number) ? (x.calendarMonths as number) : d.calendarMonths,
    lateAfterDays: Number.isInteger(x.lateAfterDays) && (x.lateAfterDays as number) >= 0 ? (x.lateAfterDays as number) : d.lateAfterDays,
    recordInterest: x.recordInterest === true,
    ...(cleanInflation(x.inflation) ? { inflation: cleanInflation(x.inflation) } : {}),
    ...(cleanCashReserves(x.cashReserves) ? { cashReserves: cleanCashReserves(x.cashReserves) } : {}),
    ...(limitsOf(x) ? { insuranceLimits: limitsOf(x) } : {}),
    advanced: x.advanced === true,
    onboarded: x.onboarded === true
  };
}

function cleanTerm(t: Record<string, unknown> | null, s: Settings, oldRules?: Rules): { term: Term; upgraded: boolean } | undefined {
  if (!t || typeof t.id !== 'string' || typeof t.accountId !== 'string' || !isDate(t.start)) return;
  const amount = Number(t.amount), rate = Number(t.rate), months = Number(t.months);
  if (!(amount > 0) || !(rate >= 0) || !(Number.isInteger(months) && months > 0)) return;
  let upgraded = false;
  const fields: Record<string, string> = typeof t.fields === 'object' && t.fields ? { ...(t.fields as Record<string, string>) } : {};
  for (const k of ['bank', 'note']) {
    if (typeof t[k] === 'string' && (t[k] as string).trim()) {
      fields[k] ??= (t[k] as string).trim();
      upgraded = true;
    }
  }
  let templateId = typeof t.templateId === 'string' ? t.templateId : undefined;
  let rules = t.rules as Partial<Rules> | undefined;
  if (!templateId) {
    upgraded = true;
    if (rules && Object.keys(rules).length) {
      templateId = CUSTOM;
      rules = { ...(oldRules ?? templateOf(s.defaultTemplate, s.ownTemplates).rules), ...rules };
    } else {
      templateId = s.defaultTemplate;
      rules = undefined;
    }
  }
  const term: Term = { id: t.id, accountId: t.accountId, amount, rate, start: t.start as string, months, templateId, fields,
    history: Array.isArray(t.history) ? (t.history as HistoryEntry[]) : [] };
  const children = cleanChildren(t.children);
  if (children.length) term.children = children;
  const withdrawals = cleanWithdrawals(t.withdrawals);
  if (withdrawals.length) term.withdrawals = withdrawals;
  if (isDate(t.closedAt)) term.closedAt = t.closedAt;
  if (typeof t.closedInterest === 'number' && Number.isFinite(t.closedInterest) && t.closedInterest >= 0) term.closedInterest = t.closedInterest;
  if (t.closedInterestBasis === 'actual' || t.closedInterestBasis === 'estimated') term.closedInterestBasis = t.closedInterestBasis;
  if (templateId === CUSTOM && rules) term.rules = rules as Rules;
  const snap = t.snapshot as RuleSnapshot | undefined;
  if (snap && typeof snap === 'object' && typeof snap.ruleId === 'string' && Number.isInteger(snap.ruleVersion) && snap.rules && typeof snap.rules === 'object')
    term.snapshot = snap;
  const s2 = withSnapshot(term, s.ownTemplates);
  return { term: s2, upgraded: upgraded || JSON.stringify(s2.snapshot) !== JSON.stringify(t.snapshot) };
}

/** Stored child terms (top-ups) that can be calculated, by date; anything else is dropped. */
function cleanChildren(x: unknown): ChildTerm[] {
  if (!Array.isArray(x)) return [];
  return x.filter((u): u is ChildTerm => Boolean(u) && typeof u.id === 'string' && isDate(u.start) && typeof u.amount === 'number' && u.amount > 0
      && (u.rate === undefined || (typeof u.rate === 'number' && u.rate >= 0)))
    .map((u) => {
      const fields = u.fields && typeof u.fields === 'object'
        ? Object.fromEntries(Object.entries(u.fields).filter(([, v]) => typeof v === 'string' && v.trim())) : {};
      return { id: u.id, amount: u.amount, start: u.start, ...(u.rate === undefined ? {} : { rate: u.rate }), ...(Object.keys(fields).length ? { fields } : {}) };
    })
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

/** Stored withdrawals that can be calculated, by date; anything else is dropped. */
export function cleanWithdrawals(x: unknown): WithdrawalRecord[] {
  if (!Array.isArray(x)) return [];
  return x.filter((w): w is WithdrawalRecord => Boolean(w) && typeof w.id === 'string' && isDate(w.date) && typeof w.amount === 'number' && w.amount > 0)
    .map((w) => ({ id: w.id, date: w.date, amount: w.amount }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The template a term follows: your own first, then the built-ins; none for Custom or a template that is gone. */
function templateFor(t: Term, own: Template[]): Template | undefined {
  if (t.templateId === CUSTOM) return;
  return own.find((x) => x.id === t.templateId) ?? BUILT_IN.find((x) => x.id === t.templateId);
}

/**
 * A term on a template keeps a snapshot of the template's rules as they were when the term was made: for a built-in,
 * the engine rule's id and version; for your own template, its id and version. It gets one of the current version
 * when it has none or its template changed. A Custom term keeps its own rules instead and has no snapshot.
 */
export function withSnapshot(t: Term, own: Template[] = []): Term {
  const tpl = templateFor(t, own);
  const ref = tpl && refOf(tpl);
  if (!tpl || !ref) {
    // A template that is gone keeps the term's snapshot (its rules still apply); Custom terms have none.
    if (!t.snapshot || (tpl === undefined && t.templateId !== CUSTOM)) return t;
    const { snapshot: _, ...rest } = t;
    return rest;
  }
  if (t.snapshot?.ruleId === ref.id) return t;
  return { ...t, snapshot: { ruleId: ref.id, ruleVersion: ref.version, rules: structuredClone(tpl.rules) } };
}

/** The rule (id and version) a term's figures come from, for the record of a posted payment. None for Custom. */
export function ruleRefOf(t: Term, s: Settings): { id: string; version: number } | undefined {
  if (t.templateId === CUSTOM) return;
  if (t.snapshot) return { id: t.snapshot.ruleId, version: t.snapshot.ruleVersion };
  const tpl = templateFor(t, s.ownTemplates);
  return tpl && refOf(tpl);
}

/** The term moved to its template's current rules and version (an explicit choice: its figures may change). */
export function upgradeRule(t: Term, own: Template[] = []): Term {
  const tpl = templateFor(t, own);
  const ref = tpl && refOf(tpl);
  if (!tpl || !ref) return t;
  return { ...t, snapshot: { ruleId: ref.id, ruleVersion: ref.version, rules: structuredClone(tpl.rules) } };
}

/** A term whose snapshot is older than its template's current version (it can be moved to it, by choice). */
export function newerRule(t: Term, own: Template[] = []): { from: number; to: number } | undefined {
  const tpl = templateFor(t, own);
  const ref = tpl && refOf(tpl);
  if (ref && t.snapshot?.ruleId === ref.id && t.snapshot.ruleVersion < ref.version) return { from: t.snapshot.ruleVersion, to: ref.version };
}

/**
 * A term's rules: its own when Custom; its snapshot when it has one (whatever its template has become since);
 * otherwise its template's. A term with neither a snapshot nor a template falls back to Generic.
 */
export function rulesFor(t: Term, s: Settings): Rules {
  if (t.templateId === CUSTOM && t.rules) return { ...BUILT_IN[0].rules, ...t.rules };
  if (t.snapshot) return t.snapshot.rules;
  return templateOf(t.templateId, s.ownTemplates).rules;
}

/**
 * Your templates with `t` saved into them. When `t` replaces a template whose rules differ, its version goes up by
 * one, so the terms made with the earlier rules keep them (and can be updated one by one).
 */
export function saveOwnTemplate(list: Template[], t: Template): Template[] {
  const old = list.find((x) => x.id === t.id);
  if (!old) return [...list, { ...t, version: t.version ?? 1 }];
  const version = sameRules(old.rules, t.rules) ? old.version ?? 1 : (old.version ?? 1) + 1;
  return list.map((x) => (x.id === t.id ? { ...t, version } : x));
}

/** Terms with their rules filled in, for the engine (which merges a term's rules over a base). */
export const resolved = (terms: Term[], s: Settings): Term[] => terms.map((t) => ({ ...t, rules: rulesFor(t, s) }));

/** Your template list: the selection, your own, and any built-in a term still uses. */
export function templateList(s: Settings, terms: Term[]): Template[] {
  const list = available(s.selection, s.ownTemplates);
  const inUse = new Set(terms.map((t) => t.templateId));
  inUse.add(s.defaultTemplate);
  return [...list, ...BUILT_IN.filter((t) => inUse.has(t.id) && !list.includes(t))];
}

/** How many terms use a template (a template in use cannot be deleted). */
export const usage = (id: string, terms: Term[]) => terms.filter((t) => t.templateId === id).length;

/** A copy of a template as your own, to change. */
export function duplicate(t: Template, existing: Template[]): Template {
  let n = 1;
  let id = `own-${t.id}`;
  while (existing.some((x) => x.id === id)) id = `own-${t.id}-${++n}`;
  const { rule: _, version: _v, status: _s, ...copy } = structuredClone(t);
  return { ...copy, id, name: `${t.name} (copy)`, builtIn: false, version: 1 };
}

/** A field id from its label: lowercase letters, digits and dashes, unique among the others. */
export function fieldId(label: string, fields: FieldDef[]): string {
  const base = label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'field';
  let id = base;
  for (let n = 2; fields.some((f) => f.id === id); n++) id = `${base}-${n}`;
  return id;
}

/** A field value, checked against its type; empty is allowed (fields are optional). */
export function checkField(f: FieldDef, v: string): string | undefined {
  const x = v.trim();
  if (!x) return;
  if (f.type === 'number' && !Number.isFinite(Number(x.replace(/,/g, '')))) return `${f.label}: a number.`;
  if (f.type === 'date' && !isDate(x)) return `${f.label}: a date.`;
  if (f.type === 'choice' && !(f.options ?? []).includes(x)) return `${f.label}: one of ${(f.options ?? []).join(', ')}.`;
}

export type { EarlyRule };
