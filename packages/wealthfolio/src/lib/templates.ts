// Templates: the interest rules of common fixed-term deposit products. A starting point, not
// advice. Figures marked "typical" vary by bank; tax is the usual withholding, not anyone's tax position. Built-ins
// cannot be edited: duplicate one into your own templates to change it.
import { DEFAULT_ROUNDING, definitionOfRules, latestRules, resolveEarly, rulesOfDefinition, type ProductInfo, type RuleStatus } from '@fructus/engine';
import type { Rules } from './engine.ts';

export interface Template {
  id: string;
  name: string;
  /** The product's own name where it has one (定期預金, Festgeld). */
  localName?: string;
  /** Other names people search with ("FD", "lãi cuối kỳ"). */
  keywords?: string[];
  builtIn?: boolean;
  /** For a built-in: its rule's status. Generic built-ins are always in the list. */
  status?: RuleStatus;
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

/**
 * The built-in templates are the newest version of each of @fructus/engine's built-in rules (its rules/*.json), with
 * the rule's product metadata. Rounding is left out when it is the default (whole units, half up), as templates were
 * before it existed.
 */
/** A template's product fields from a rule's product block (usual terms default to 12 months). */
export function fromProduct(p: ProductInfo = {}): Pick<Template, 'localName' | 'keywords' | 'terms' | 'insured' | 'note'> {
  return {
    ...(p.localName ? { localName: p.localName } : {}), ...(p.keywords?.length ? { keywords: [...p.keywords] } : {}),
    terms: [...(p.terms ?? [12])],
    ...(p.depositInsurance ? { insured: { limit: Number(p.depositInsurance.limit), currency: p.depositInsurance.currency } } : {}),
    note: p.note ?? ''
  };
}

/** A rule's product block from a template's product fields (for export). */
export function toProduct(t: Template): ProductInfo {
  return {
    ...(t.localName ? { localName: t.localName } : {}), ...(t.keywords?.length ? { keywords: t.keywords.slice(0, 50) } : {}),
    terms: t.terms.length ? t.terms : [12],
    ...(t.insured ? { depositInsurance: { limit: String(t.insured.limit), currency: t.insured.currency } } : {}),
    ...(t.note.trim() ? { note: t.note.slice(0, 2000) } : {})
  };
}

export const BUILT_IN: Template[] = latestRules().map((def) => {
  const { rounding, ...rest } = rulesOfDefinition(def);
  const rules: Rules = rounding && (rounding.decimals !== DEFAULT_ROUNDING.decimals || rounding.mode !== DEFAULT_ROUNDING.mode) ? { ...rest, rounding } : rest;
  return {
    id: def.id, name: def.name, builtIn: true, status: def.status, rule: { id: def.id, version: def.version }, rules, ...fromProduct(def.product)
  };
});

/** A built-in that describes no particular product: always in the list. */
export const isGeneric = (t: Template) => t.builtIn === true && t.status === 'generic';

/** An early-withdrawal rule in one spelling: shorthand expanded; with no steps, how time is counted does not matter. */
function oneEarly(e: Rules['early']): Rules['early'] {
  const x = resolveEarly(e);
  return x.kind === 'tiered' && !x.steps.length ? { ...x, by: 'months' } : x;
}

/** Rules in one spelling (defaults filled in, shorthand expanded, keys sorted at every level), to tell when two are the same. */
const canonical = (r: Rules) =>
  JSON.stringify(rulesOfDefinition(definitionOfRules({ ...r, early: oneEarly(r.early) }, { id: 'x', version: 1, name: 'x' })), (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);

/** Whether two sets of rules calculate the same (absent defaults and key order do not matter). */
export const sameRules = (a: Rules, b: Rules) => canonical(a) === canonical(b);

/** The rule reference a template's terms keep in their snapshot: a built-in's engine rule, or your template's id and version. */
export const refOf = (t: Template): { id: string; version: number } | undefined => (t.builtIn ? t.rule : { id: t.id, version: t.version ?? 1 });

export const templateOf = (id: string | undefined, own: Template[] = []) =>
  own.find((t) => t.id === id) ?? BUILT_IN.find((t) => t.id === id) ?? BUILT_IN[0];

/** Which built-in templates your list shows, by id. Empty: all of them. Generic built-ins are always shown. */
export interface Selection {
  templates: string[];
}

/** Your list: your own templates first, then the selected built-ins in the library's order. */
export function available(sel: Selection, own: Template[] = []): Template[] {
  const everything = !sel.templates.length;
  return [...own, ...BUILT_IN.filter((t) => everything || isGeneric(t) || sel.templates.includes(t.id))];
}

// The rule library: a built-in is "added" when your list shows it. Generic ones are always there. An empty selection
// shows every built-in, so taking one out of it lists all the others explicitly.

export const isAdded = (sel: Selection, t: Template) => isGeneric(t) || available(sel).some((x) => x.id === t.id);

export function addTemplate(sel: Selection, id: string): Selection {
  return sel.templates.includes(id) ? sel : { templates: [...sel.templates, id] };
}

export function removeTemplate(sel: Selection, id: string): Selection {
  const t = BUILT_IN.find((x) => x.id === id);
  if (!t || isGeneric(t)) return sel;
  const from = sel.templates.length ? sel.templates : BUILT_IN.filter((x) => !isGeneric(x)).map((x) => x.id);
  const templates = from.filter((x) => x !== id);
  // Taking out the last one would make the selection empty, which means "all": keep generic only instead.
  return { templates: templates.length ? templates : ['generic'] };
}
