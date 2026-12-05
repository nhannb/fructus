// Templates: the interest rules of common fixed-term deposit products, by country. A starting point, not
// advice. Figures marked "typical" vary by bank; tax is the usual withholding, not anyone's tax position. Built-ins
// cannot be edited: duplicate one into your own templates to change it.
import { BUILT_IN_PRESETS, DEFAULT_ROUNDING, definitionOfRules, findRule, rulesOfDefinition } from '@fructus/engine';
import type { Rules } from './engine.ts';

export interface Template {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2; none for the generic one. */
  country?: string;
  /** The product's own name where it has one (定期預金, Festgeld). */
  localName?: string;
  /** Other names people search with ("FD", "lãi cuối kỳ"). */
  keywords?: string[];
  builtIn?: boolean;
  /** For a built-in: the engine rule (id and version) its rules come from. */
  rule?: { id: string; version: number };
  /**
   * For your own template: its version, raised by one each time its rules change (absent means 1). Terms keep the
   * version they were made with (settings.ts), so editing a template never changes an existing term's figures.
   */
  version?: number;
  rules: Rules;
  /** Term lengths in months the product is usually sold in; the first is the form's default. */
  terms: number[];
  /** Deposit insurance per depositor per bank. */
  insured?: { limit: number; currency: string };
  /** What varies by bank, and what the rules leave out. */
  note: string;
  /** For a template imported from a rule pack: the rule it came from, its status and sources. */
  origin?: { ruleId: string; ruleVersion: number; status: 'generic' | 'community' | 'verified'; sources: { title: string; url?: string }[] };
}

export const COUNTRIES: Record<string, string> = {
  VN: 'Vietnam', JP: 'Japan', KR: 'South Korea', CN: 'China (mainland)', TW: 'Taiwan', HK: 'Hong Kong', SG: 'Singapore',
  US: 'United States', GB: 'United Kingdom', DE: 'Germany', AU: 'Australia', IN: 'India'
};

/**
 * The built-in templates are @fructus/engine's built-in product presets (its rules/*.json), each with its rule's
 * figures. Rounding is left out when it is the default (whole units, half up), as templates were before it existed.
 */
export const BUILT_IN: Template[] = BUILT_IN_PRESETS.map((p) => {
  const def = findRule(p.rule.id, p.rule.version);
  if (!def) throw new Error(`Built-in preset ${p.id}: rule ${p.rule.id}@${p.rule.version} missing`);
  const { rounding, ...rest } = rulesOfDefinition(def);
  const rules: Rules = rounding && (rounding.decimals !== DEFAULT_ROUNDING.decimals || rounding.mode !== DEFAULT_ROUNDING.mode) ? { ...rest, rounding } : rest;
  return {
    id: p.id, name: p.name, ...(p.jurisdiction ? { country: p.jurisdiction } : {}), ...(p.localName ? { localName: p.localName } : {}),
    ...(p.keywords?.length ? { keywords: [...p.keywords] } : {}),
    builtIn: true, rule: { ...p.rule }, rules, terms: [...p.terms],
    ...(p.depositInsurance ? { insured: { limit: Number(p.depositInsurance.limit), currency: p.depositInsurance.currency } } : {}),
    note: p.note ?? ''
  };
});

/** Rules in one spelling (defaults filled in, keys sorted at every level), to tell when two are the same. */
const canonical = (r: Rules) =>
  JSON.stringify(rulesOfDefinition(definitionOfRules(r, { id: 'x', version: 1, name: 'x' })), (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);

/** Whether two sets of rules calculate the same (absent defaults and key order do not matter). */
export const sameRules = (a: Rules, b: Rules) => canonical(a) === canonical(b);

/** The rule reference a template's terms keep in their snapshot: a built-in's engine rule, or your template's id and version. */
export const refOf = (t: Template): { id: string; version: number } | undefined => (t.builtIn ? t.rule : { id: t.id, version: t.version ?? 1 });

export const templateOf = (id: string | undefined, own: Template[] = []) =>
  own.find((t) => t.id === id) ?? BUILT_IN.find((t) => t.id === id) ?? BUILT_IN[0];

// The base currency's country: a guess for the template filter on a first visit, which the user can change.
// Euro is ambiguous: Germany is the one euro country with templates; say it is a guess.
const BY_CURRENCY: Record<string, string> = {
  VND: 'VN', JPY: 'JP', KRW: 'KR', CNY: 'CN', TWD: 'TW', HKD: 'HK', SGD: 'SG', USD: 'US', GBP: 'GB', EUR: 'DE', AUD: 'AU', INR: 'IN'
};

export function guessCountry(baseCurrency: string | undefined): { country?: string; sure: boolean } {
  const country = BY_CURRENCY[(baseCurrency ?? '').toUpperCase()];
  return { country, sure: Boolean(country) && baseCurrency?.toUpperCase() !== 'EUR' };
}

/**
 * Which built-in templates your list shows: any mix of whole countries and single templates. Empty: all of them.
 * A first visit starts from the country guessed from the base currency (`initialSelection`).
 */
export interface Selection {
  countries: string[];
  templates: string[];
}

export const initialSelection = (baseCurrency: string | undefined): Selection => {
  const { country } = guessCountry(baseCurrency);
  return { countries: country ? [country] : [], templates: [] };
};

/** Your list: your own templates first, then the generic one, then the selected built-ins in the library's order. */
export function available(sel: Selection, own: Template[] = []): Template[] {
  const everything = !sel.countries.length && !sel.templates.length;
  const built = BUILT_IN.filter((t) => everything || !t.country || sel.countries.includes(t.country) || sel.templates.includes(t.id));
  return [...own, ...built];
}

/** A template a term still uses stays in the list even if its country was deselected, so no term loses its rules. */
export function availableFor(sel: Selection, own: Template[], inUse: string[]): Template[] {
  const list = available(sel, own);
  const extra = BUILT_IN.filter((t) => inUse.includes(t.id) && !list.includes(t));
  return [...list, ...extra];
}

// The rule library: a built-in is "added" when your list shows it. Generic ones are always there. An empty selection
// shows every built-in, so taking one out of it lists all the others explicitly.

export const isAdded = (sel: Selection, t: Template) => !t.country || available(sel).some((x) => x.id === t.id);

export function addTemplate(sel: Selection, id: string): Selection {
  return sel.templates.includes(id) ? sel : { ...sel, templates: [...sel.templates, id] };
}

export function removeTemplate(sel: Selection, id: string): Selection {
  const t = BUILT_IN.find((x) => x.id === id);
  if (!t?.country) return sel;
  if (!sel.countries.length && !sel.templates.length)
    return { countries: [], templates: BUILT_IN.filter((x) => x.country && x.id !== id).map((x) => x.id) };
  const countries = sel.countries.filter((c) => c !== t.country);
  const fromCountry = sel.countries.includes(t.country) ? BUILT_IN.filter((x) => x.country === t.country && x.id !== id).map((x) => x.id) : [];
  const templates = [...new Set([...sel.templates, ...fromCountry])].filter((x) => x !== id);
  // Taking out the last one would make the selection empty, which means "all": keep generic only instead.
  return { countries, templates: countries.length || templates.length ? templates : ['generic'] };
}
