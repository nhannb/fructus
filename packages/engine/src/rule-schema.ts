// Interest rules as JSON, safe to import from anyone. A rule file is data checked against a closed list of fields and
// values: nothing in it is executed, unknown fields are refused, and a method the engine does not support is an
// error, never approximated.
//
// Three things are kept apart:
//   RuleDefinition  how interest is calculated (method, day count, payout, tax, rounding, early withdrawal).
//   ProductPreset   a product people buy (a country's term deposit): a rule by id and version, plus defaults.
//   Deposit         an actual contract (interest.ts); it should keep a snapshot of the rule version it was made with.
import { isDate } from './dates.ts';
import { ROUNDING_MODES, type Rounding } from './decimal.ts';
import { DEFAULT_ROUNDING, type Access, type Compounding, type DayCount, type EarlyRule, type Payout, type Penalty, type Rules } from './rules.ts';

export const RULE_SCHEMA_VERSION = 1;

export type RuleStatus = 'generic' | 'community' | 'verified';

export interface RuleExample {
  description?: string;
  principal: string;
  ratePct: string;
  start: string;
  months: number;
  asOf: string;
  expect: { accruedGross?: string; expectedGross?: string; expectedNet?: string; earlyWithdrawalNet?: string };
}

export interface RuleDefinition {
  id: string;
  /** Bumped on any change that can change a figure. Deposits keep the version they were made with. */
  version: number;
  name: string;
  /** ISO 3166-1 alpha-2, or absent for a generic rule. */
  jurisdiction?: string;
  /** generic: no country's product; community: contributed, not checked against a bank's terms; verified: checked, with sources. */
  status: RuleStatus;
  description?: string;
  calculation: {
    method: 'simple-interest' | 'compound-interest';
    /** Only for compound-interest. */
    compounding?: Exclude<Compounding, 'simple'>;
    dayCount: DayCount;
    payout: Payout;
  };
  tax: { withheldPct: number };
  rounding: Rounding;
  earlyWithdrawal: EarlyRule;
  /** Whether money can come out before maturity (default: allowed, no notice). */
  access?: Access;
  /** Monetary charges for withdrawing early, reported apart from interest. */
  penalties?: Penalty[];
  sources?: { title: string; url?: string }[];
  limitations?: string[];
  examples?: RuleExample[];
}

export interface ProductPreset {
  id: string;
  name: string;
  /** The product's own name where it has one (定期預金, Festgeld). */
  localName?: string;
  /** Other names people search with: local and common terms, abbreviations ("FD", "CD", "lãi cuối kỳ"). */
  keywords?: string[];
  jurisdiction?: string;
  rule: { id: string; version: number };
  /** Term lengths in months the product is usually sold in; the first is the default. */
  terms: number[];
  /** Deposit insurance per depositor per institution. */
  depositInsurance?: { limit: string; currency: string };
  note?: string;
}

/** A file of rules and presets, usually one jurisdiction's. */
export interface RulePack {
  schemaVersion: number;
  jurisdiction?: string;
  rules: RuleDefinition[];
  presets: ProductPreset[];
}

export type Checked<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const COMPOUNDING = ['daily', 'monthly', 'quarterly', 'semiannual', 'annual'] as const;
const DAY_COUNT = ['act365', 'act360', '30/360'] as const;
const PAYOUT = ['maturity', 'monthly', 'quarterly', 'semiannual', 'annual'] as const;
const STATUS = ['generic', 'community', 'verified'] as const;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** A decimal string that may be negative (an expected figure: early-withdrawal interest can be below 0). */
const DECIMAL = /^-?\d{1,20}(\.\d{1,12})?$/;
/** A decimal string, 0 or more: an amount or a rate. */
const AMOUNT = /^\d{1,20}(\.\d{1,12})?$/;
const MAX_TEXT = 2000;
const MAX_LIST = 50;

/** Collects errors with a path ("rules[2].calculation.dayCount: ...") while walking untrusted JSON. */
class Check {
  errors: string[] = [];
  fail(path: string, msg: string) {
    if (this.errors.length < 100) this.errors.push(`${path}: ${msg}`);
  }
  object(x: unknown, path: string, allowed: readonly string[], required: readonly string[]): x is Record<string, unknown> {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) {
      this.fail(path, 'an object');
      return false;
    }
    for (const k of Object.keys(x)) if (!allowed.includes(k)) this.fail(`${path}.${k}`, 'not a known field');
    for (const k of required) if (!(k in x)) this.fail(`${path}.${k}`, 'required');
    return true;
  }
  oneOf<T extends string>(x: unknown, path: string, values: readonly T[]): x is T {
    if (typeof x === 'string' && (values as readonly string[]).includes(x)) return true;
    this.fail(path, `one of ${values.join(', ')}${typeof x === 'string' ? ` (not "${x}")` : ''}`);
    return false;
  }
  text(x: unknown, path: string, optional = false) {
    if (optional && x === undefined) return;
    if (typeof x !== 'string' || !x.trim() || x.length > MAX_TEXT) this.fail(path, `text, 1 to ${MAX_TEXT} characters`);
  }
  id(x: unknown, path: string) {
    if (typeof x !== 'string' || !ID.test(x)) this.fail(path, 'an id: lowercase letters, digits and dashes');
  }
  number(x: unknown, path: string, min: number, max: number, integer = false) {
    if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max || (integer && !Number.isInteger(x)))
      this.fail(path, `${integer ? 'a whole number' : 'a number'} from ${min} to ${max}`);
  }
  list(x: unknown, path: string, optional = false): x is unknown[] {
    if (optional && x === undefined) return false;
    if (!Array.isArray(x) || x.length > MAX_LIST) {
      this.fail(path, `a list of at most ${MAX_LIST}`);
      return false;
    }
    return true;
  }
  jurisdiction(x: unknown, path: string) {
    if (x !== undefined && (typeof x !== 'string' || !/^[A-Z]{2}$/.test(x))) this.fail(path, 'an ISO 3166-1 alpha-2 code (VN, DE)');
  }
}

function checkEarly(c: Check, e: unknown, path: string) {
  if (typeof e !== 'object' || e === null || !('kind' in e)) return void c.fail(path, 'an object with a kind');
  const kind = (e as { kind: unknown }).kind;
  if (!c.oneOf(kind, `${path}.kind`, ['none', 'demand', 'fraction', 'penaltyMonths', 'ratePenalty', 'tiered'] as const)) return;
  const x = e as Record<string, unknown>;
  if (kind === 'none') c.object(e, path, ['kind'], []);
  else if (kind === 'demand') c.object(e, path, ['kind', 'rate'], ['rate']) && c.number(x.rate, `${path}.rate`, 0, 100);
  else if (kind === 'fraction') c.object(e, path, ['kind', 'pct'], ['pct']) && c.number(x.pct, `${path}.pct`, 0, 100);
  else if (kind === 'ratePenalty') c.object(e, path, ['kind', 'points'], ['points']) && c.number(x.points, `${path}.points`, 0, 100);
  else if (kind === 'penaltyMonths') {
    if (!c.object(e, path, ['kind', 'months', 'byTerm'], ['months'])) return;
    c.number(x.months, `${path}.months`, 0, 120);
    if (c.list(x.byTerm, `${path}.byTerm`, true))
      (x.byTerm as unknown[]).forEach((s, i) => {
        const p = `${path}.byTerm[${i}]`;
        if (c.object(s, p, ['upToMonths', 'months'], ['upToMonths', 'months'])) {
          c.number(s.upToMonths, `${p}.upToMonths`, 1, 600, true);
          c.number(s.months, `${p}.months`, 0, 120);
        }
      });
  } else {
    if (!c.object(e, path, ['kind', 'by', 'steps', 'floorRate'], ['kind', 'by', 'steps', 'floorRate'])) return;
    c.oneOf(x.by, `${path}.by`, ['months', 'share'] as const);
    c.number(x.floorRate, `${path}.floorRate`, 0, 100);
    if (c.list(x.steps, `${path}.steps`))
      (x.steps as unknown[]).forEach((s, i) => {
        const p = `${path}.steps[${i}]`;
        if (c.object(s, p, ['from', 'keepPct'], ['from', 'keepPct'])) {
          // `from` is whole months held (by: months) or a share of the term in % (by: share).
          c.number(s.from, `${p}.from`, 0, x.by === 'share' ? 100 : 600);
          c.number(s.keepPct, `${p}.keepPct`, 0, 100);
        }
      });
  }
}

function checkRule(c: Check, r: unknown, path: string) {
  const fields = ['id', 'version', 'name', 'jurisdiction', 'status', 'description', 'calculation', 'tax', 'rounding', 'earlyWithdrawal', 'access', 'penalties', 'sources', 'limitations', 'examples'];
  if (!c.object(r, path, fields, ['id', 'version', 'name', 'status', 'calculation', 'tax', 'rounding', 'earlyWithdrawal'])) return;
  c.id(r.id, `${path}.id`);
  c.number(r.version, `${path}.version`, 1, 1_000_000, true);
  c.text(r.name, `${path}.name`);
  c.jurisdiction(r.jurisdiction, `${path}.jurisdiction`);
  c.oneOf(r.status, `${path}.status`, STATUS);
  c.text(r.description, `${path}.description`, true);
  const calc = r.calculation;
  if (c.object(calc, `${path}.calculation`, ['method', 'compounding', 'dayCount', 'payout'], ['method', 'dayCount', 'payout'])) {
    if (c.oneOf(calc.method, `${path}.calculation.method`, ['simple-interest', 'compound-interest'] as const)) {
      if (calc.method === 'compound-interest') c.oneOf(calc.compounding, `${path}.calculation.compounding`, COMPOUNDING);
      else if (calc.compounding !== undefined) c.fail(`${path}.calculation.compounding`, 'only for compound-interest');
    }
    c.oneOf(calc.dayCount, `${path}.calculation.dayCount`, DAY_COUNT);
    c.oneOf(calc.payout, `${path}.calculation.payout`, PAYOUT);
  }
  if (c.object(r.tax, `${path}.tax`, ['withheldPct'], ['withheldPct'])) c.number(r.tax.withheldPct, `${path}.tax.withheldPct`, 0, 100);
  if (c.object(r.rounding, `${path}.rounding`, ['decimals', 'mode'], ['decimals', 'mode'])) {
    c.number(r.rounding.decimals, `${path}.rounding.decimals`, 0, 12, true);
    c.oneOf(r.rounding.mode, `${path}.rounding.mode`, ROUNDING_MODES);
  }
  checkEarly(c, r.earlyWithdrawal, `${path}.earlyWithdrawal`);
  if (r.access !== undefined && c.object(r.access, `${path}.access`, ['early', 'noticeDays', 'minHoldingDays', 'partial'], ['early'])) {
    c.oneOf(r.access.early, `${path}.access.early`, ['allowed', 'not-allowed'] as const);
    if (r.access.noticeDays !== undefined) c.number(r.access.noticeDays, `${path}.access.noticeDays`, 0, 365, true);
    if (r.access.minHoldingDays !== undefined) c.number(r.access.minHoldingDays, `${path}.access.minHoldingDays`, 0, 3650, true);
    const pa = r.access.partial;
    if (pa !== undefined && c.object(pa, `${path}.access.partial`, ['minAmount', 'minRemaining', 'increment'], []))
      for (const k of ['minAmount', 'minRemaining', 'increment'] as const)
        if (pa[k] !== undefined && (typeof pa[k] !== 'string' || !AMOUNT.test(pa[k] as string))) c.fail(`${path}.access.partial.${k}`, 'a decimal string, 0 or more');
  }
  if (c.list(r.penalties, `${path}.penalties`, true))
    (r.penalties as unknown[]).forEach((x, i) => {
      const p = `${path}.penalties[${i}]`;
      if (typeof x !== 'object' || x === null || !('basis' in x)) return void c.fail(p, 'an object with a basis');
      const basis = (x as { basis: unknown }).basis;
      if (!c.oneOf(basis, `${p}.basis`, ['fixed', 'withdrawn-pct', 'annualized-bps'] as const)) return;
      const value = basis === 'fixed' ? 'amount' : basis === 'withdrawn-pct' ? 'pct' : 'bps';
      if (!c.object(x, p, ['basis', value, 'untilMonths', 'label'], ['basis', value])) return;
      const v = (x as Record<string, unknown>)[value];
      if (basis === 'fixed') {
        if (typeof v !== 'string' || !AMOUNT.test(v)) c.fail(`${p}.amount`, 'a decimal string, 0 or more');
      } else c.number(v, `${p}.${value}`, 0, basis === 'withdrawn-pct' ? 100 : 10_000);
      const o = x as Record<string, unknown>;
      if (o.untilMonths !== undefined) c.number(o.untilMonths, `${p}.untilMonths`, 1, 600, true);
      c.text(o.label, `${p}.label`, true);
    });
  if (c.list(r.sources, `${path}.sources`, true))
    (r.sources as unknown[]).forEach((s, i) => {
      const p = `${path}.sources[${i}]`;
      if (c.object(s, p, ['title', 'url'], ['title'])) {
        c.text(s.title, `${p}.title`);
        if (s.url !== undefined && (typeof s.url !== 'string' || !/^https:\/\/\S{1,500}$/.test(s.url))) c.fail(`${p}.url`, 'an https:// link');
      }
    });
  if (c.list(r.limitations, `${path}.limitations`, true)) (r.limitations as unknown[]).forEach((l, i) => c.text(l, `${path}.limitations[${i}]`));
  if (c.list(r.examples, `${path}.examples`, true))
    (r.examples as unknown[]).forEach((e, i) => {
      const p = `${path}.examples[${i}]`;
      if (!c.object(e, p, ['description', 'principal', 'ratePct', 'start', 'months', 'asOf', 'expect'], ['principal', 'ratePct', 'start', 'months', 'asOf', 'expect'])) return;
      c.text(e.description, `${p}.description`, true);
      if (typeof e.principal !== 'string' || !AMOUNT.test(e.principal) || /^0+(\.0+)?$/.test(e.principal)) c.fail(`${p}.principal`, 'a decimal string above 0');
      if (typeof e.ratePct !== 'string' || !AMOUNT.test(e.ratePct)) c.fail(`${p}.ratePct`, 'a decimal string, 0 or more');
      for (const k of ['start', 'asOf'] as const) if (!isDate(e[k])) c.fail(`${p}.${k}`, 'a calendar date, YYYY-MM-DD');
      c.number(e.months, `${p}.months`, 1, 600, true);
      if (c.object(e.expect, `${p}.expect`, ['accruedGross', 'expectedGross', 'expectedNet', 'earlyWithdrawalNet'], []))
        for (const [k, v] of Object.entries(e.expect)) if (typeof v !== 'string' || !DECIMAL.test(v)) c.fail(`${p}.expect.${k}`, 'a decimal string');
    });
}

function checkPreset(c: Check, p: unknown, path: string) {
  const fields = ['id', 'name', 'localName', 'keywords', 'jurisdiction', 'rule', 'terms', 'depositInsurance', 'note'];
  if (!c.object(p, path, fields, ['id', 'name', 'rule', 'terms'])) return;
  c.id(p.id, `${path}.id`);
  c.text(p.name, `${path}.name`);
  c.text(p.localName, `${path}.localName`, true);
  if (c.list(p.keywords, `${path}.keywords`, true))
    (p.keywords as unknown[]).forEach((k, i) => {
      if (typeof k !== 'string' || !k.trim() || k.length > 60) c.fail(`${path}.keywords[${i}]`, 'text, 1 to 60 characters');
    });
  c.jurisdiction(p.jurisdiction, `${path}.jurisdiction`);
  if (c.object(p.rule, `${path}.rule`, ['id', 'version'], ['id', 'version'])) {
    c.id(p.rule.id, `${path}.rule.id`);
    c.number(p.rule.version, `${path}.rule.version`, 1, 1_000_000, true);
  }
  if (c.list(p.terms, `${path}.terms`)) {
    if (!(p.terms as unknown[]).length) c.fail(`${path}.terms`, 'at least one');
    (p.terms as unknown[]).forEach((t, i) => c.number(t, `${path}.terms[${i}]`, 1, 600, true));
  }
  if (p.depositInsurance !== undefined && c.object(p.depositInsurance, `${path}.depositInsurance`, ['limit', 'currency'], ['limit', 'currency'])) {
    if (typeof p.depositInsurance.limit !== 'string' || !AMOUNT.test(p.depositInsurance.limit)) c.fail(`${path}.depositInsurance.limit`, 'a decimal string, 0 or more');
    if (typeof p.depositInsurance.currency !== 'string' || !/^[A-Z]{3}$/.test(p.depositInsurance.currency)) c.fail(`${path}.depositInsurance.currency`, 'an ISO 4217 code');
  }
  c.text(p.note, `${path}.note`, true);
}

export function validateRule(x: unknown): Checked<RuleDefinition> {
  const c = new Check();
  checkRule(c, x, 'rule');
  return c.errors.length ? { ok: false, errors: c.errors } : { ok: true, value: x as RuleDefinition };
}

export function validatePreset(x: unknown): Checked<ProductPreset> {
  const c = new Check();
  checkPreset(c, x, 'preset');
  return c.errors.length ? { ok: false, errors: c.errors } : { ok: true, value: x as ProductPreset };
}

/** A whole pack: every rule and preset valid, ids unique, and every preset's rule (id and version) in the pack. */
export function validatePack(x: unknown): Checked<RulePack> {
  const c = new Check();
  if (!c.object(x, 'pack', ['schemaVersion', 'jurisdiction', 'rules', 'presets'], ['schemaVersion', 'rules', 'presets'])) return { ok: false, errors: c.errors };
  if (x.schemaVersion !== RULE_SCHEMA_VERSION) c.fail('pack.schemaVersion', `${RULE_SCHEMA_VERSION} (this engine reads schema version ${RULE_SCHEMA_VERSION} only)`);
  c.jurisdiction(x.jurisdiction, 'pack.jurisdiction');
  const rules = c.list(x.rules, 'pack.rules') ? (x.rules as unknown[]) : [];
  const presets = c.list(x.presets, 'pack.presets') ? (x.presets as unknown[]) : [];
  rules.forEach((r, i) => checkRule(c, r, `pack.rules[${i}]`));
  presets.forEach((p, i) => checkPreset(c, p, `pack.presets[${i}]`));
  if (!c.errors.length) {
    const seen = new Set<string>();
    for (const r of rules as RuleDefinition[]) {
      const key = `${r.id}@${r.version}`;
      if (seen.has(key)) c.fail('pack.rules', `${key} twice`);
      seen.add(key);
    }
    const ids = new Set<string>();
    for (const p of presets as ProductPreset[]) {
      if (ids.has(p.id)) c.fail('pack.presets', `${p.id} twice`);
      ids.add(p.id);
      if (!seen.has(`${p.rule.id}@${p.rule.version}`)) c.fail(`pack.presets.${p.id}.rule`, `${p.rule.id}@${p.rule.version} is not in the pack`);
    }
  }
  return c.errors.length ? { ok: false, errors: c.errors } : { ok: true, value: x as unknown as RulePack };
}

/** Parses and validates a pack from JSON text (an import). Refuses large files before parsing them. */
export function parsePack(text: string, maxBytes = 256_000): Checked<RulePack> {
  if (text.length > maxBytes) return { ok: false, errors: [`file: larger than ${maxBytes} characters`] };
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`file: not JSON (${(e as Error).message})`] };
  }
  return validatePack(x);
}

/** The engine's Rules for a rule definition. Takes a validated definition. */
export function rulesOfDefinition(d: RuleDefinition): Rules {
  return {
    compounding: d.calculation.method === 'simple-interest' ? 'simple' : d.calculation.compounding!,
    dayCount: d.calculation.dayCount,
    payout: d.calculation.payout,
    taxPct: d.tax.withheldPct,
    early: d.earlyWithdrawal,
    rounding: { ...d.rounding },
    ...(d.access ? { access: structuredClone(d.access) } : {}),
    ...(d.penalties?.length ? { penalties: structuredClone(d.penalties) } : {})
  };
}

/** A rule definition for Rules (exporting a user's own rules). */
export function definitionOfRules(r: Rules, meta: Pick<RuleDefinition, 'id' | 'version' | 'name'> & Partial<RuleDefinition>): RuleDefinition {
  return {
    status: 'community',
    ...meta,
    calculation: {
      method: r.compounding === 'simple' ? 'simple-interest' : 'compound-interest',
      ...(r.compounding === 'simple' ? {} : { compounding: r.compounding }),
      dayCount: r.dayCount,
      payout: r.payout
    },
    tax: { withheldPct: r.taxPct },
    rounding: { ...(r.rounding ?? DEFAULT_ROUNDING) },
    earlyWithdrawal: r.early,
    ...(r.access ? { access: structuredClone(r.access) } : {}),
    ...(r.penalties?.length ? { penalties: structuredClone(r.penalties) } : {})
  };
}

/** What a deposit keeps of its rule, so a later version of the rule never changes its figures. */
export interface RuleSnapshot {
  ruleId: string;
  ruleVersion: number;
  rules: Rules;
}

export const snapshotOf = (d: RuleDefinition): RuleSnapshot => ({ ruleId: d.id, ruleVersion: d.version, rules: structuredClone(rulesOfDefinition(d)) });
