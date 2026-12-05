// Your templates as a Fructus rule pack (JSON), and a pack back into templates of your own. A pack is checked by the
// engine's strict validator before anything is shown; nothing in it is run; nothing is added until you choose to.
import {
  definitionOfRules, latestRules, parsePack, rulesOfDefinition, runExamples, validatePack, type Checked, type RuleDefinition, type RulePack
} from '@fructus/engine';
import { BUILT_IN, sameRules, type Template } from './templates.ts';

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'rule';

/** Your own templates as a pack, one rule each, with the template's product details on the rule. */
export function exportPack(own: Template[]): RulePack {
  const used = new Set<string>();
  const rules: RuleDefinition[] = [];
  for (const t of own) {
    let id = slug(t.id);
    for (let n = 2; used.has(id); n++) id = `${slug(t.id)}-${n}`;
    used.add(id);
    rules.push(definitionOfRules(t.rules, {
      id, version: t.version ?? t.origin?.ruleVersion ?? 1, name: t.name, status: 'community',
      ...(t.localName ? { localName: t.localName } : {}), ...(t.keywords?.length ? { keywords: t.keywords.slice(0, 50) } : {}),
      terms: t.terms.length ? t.terms : [12],
      ...(t.insured ? { depositInsurance: { limit: String(t.insured.limit), currency: t.insured.currency } } : {}),
      ...(t.note.trim() ? { note: t.note.slice(0, 2000) } : {})
    }));
  }
  const pack: RulePack = { schemaVersion: 1, rules };
  const v = validatePack(pack);
  if (!v.ok) throw new Error(`Export: ${v.errors.join('; ')}`);
  return pack;
}

export interface ImportItem {
  /** The rule's id in the pack. */
  ruleId: string;
  template: Template;
  rule: RuleDefinition;
  /** The same rules as a built-in or one of yours already (by rules, not by name). */
  sameAs?: string;
  /** How many figures stated in the rule's worked examples the engine does not reproduce (0: all as written, or none). */
  failedExamples: number;
}

/**
 * The templates a pack would add, for review. The newest version of each rule in the pack becomes a template of your
 * own (ids made unique), with its figures, product details and where it came from. Nothing is saved here.
 */
export function readPack(text: string, own: Template[]): Checked<ImportItem[]> {
  const v = parsePack(text);
  if (!v.ok) return v;
  const taken = new Set([...BUILT_IN, ...own].map((t) => t.id));
  const items = latestRules(v.value.rules).map((rule) => {
    let id = `own-${rule.id}`;
    for (let n = 2; taken.has(id); n++) id = `own-${rule.id}-${n}`;
    taken.add(id);
    const rules = rulesOfDefinition(rule);
    const template: Template = {
      id, name: rule.name, ...(rule.localName ? { localName: rule.localName } : {}), ...(rule.keywords?.length ? { keywords: [...rule.keywords] } : {}),
      builtIn: false, version: rule.version, rules, terms: [...(rule.terms ?? [12])],
      ...(rule.depositInsurance ? { insured: { limit: Number(rule.depositInsurance.limit), currency: rule.depositInsurance.currency } } : {}),
      note: [rule.note, ...(rule.limitations ?? [])].filter(Boolean).join(' '),
      origin: { ruleId: rule.id, ruleVersion: rule.version, status: rule.status, sources: rule.sources ?? [] }
    };
    const sameAs = [...BUILT_IN, ...own].find((t) => sameRules(t.rules, rules))?.name;
    const failedExamples = runExamples(rule).filter((c) => !c.ok).length;
    return { ruleId: rule.id, template, rule, failedExamples, ...(sameAs ? { sameAs } : {}) };
  });
  return { ok: true, value: items };
}
