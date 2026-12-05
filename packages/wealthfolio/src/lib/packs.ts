// Your templates as a Fructus rule pack (JSON), and a pack back into templates of your own. A pack is checked by the
// engine's strict validator before anything is shown; nothing in it is run; nothing is added until you choose to.
import {
  definitionOfRules, parsePack, rulesOfDefinition, runExamples, validatePack, type Checked, type RuleDefinition, type RulePack
} from '@fructus/engine';
import { BUILT_IN, sameRules, type Template } from './templates.ts';

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'rule';

/** Your own templates as a pack, one rule and one preset each. */
export function exportPack(own: Template[]): RulePack {
  const used = new Set<string>();
  const rules: RuleDefinition[] = [];
  const presets: RulePack['presets'] = [];
  for (const t of own) {
    let id = slug(t.id);
    for (let n = 2; used.has(id); n++) id = `${slug(t.id)}-${n}`;
    used.add(id);
    rules.push(definitionOfRules(t.rules, { id, version: t.version ?? t.origin?.ruleVersion ?? 1, name: t.name, ...(t.country ? { jurisdiction: t.country } : {}), status: 'community' }));
    presets.push({
      id, name: t.name, ...(t.localName ? { localName: t.localName } : {}), ...(t.keywords?.length ? { keywords: t.keywords.slice(0, 50) } : {}),
      ...(t.country ? { jurisdiction: t.country } : {}), rule: { id, version: t.version ?? t.origin?.ruleVersion ?? 1 }, terms: t.terms.length ? t.terms : [12],
      ...(t.insured ? { depositInsurance: { limit: String(t.insured.limit), currency: t.insured.currency } } : {}),
      ...(t.note.trim() ? { note: t.note.slice(0, 2000) } : {})
    });
  }
  const pack: RulePack = { schemaVersion: 1, rules, presets };
  const v = validatePack(pack);
  if (!v.ok) throw new Error(`Export: ${v.errors.join('; ')}`);
  return pack;
}

export interface ImportItem {
  presetId: string;
  template: Template;
  rule: RuleDefinition;
  /** The same rules as a built-in or one of yours already (by rules, not by name). */
  sameAs?: string;
  /** How many figures stated in the rule's worked examples the engine does not reproduce (0: all as written, or none). */
  failedExamples: number;
}

/**
 * The templates a pack would add, for review. Each preset becomes a template of your own (ids made unique), with its
 * rule's figures and where it came from. Nothing is saved here.
 */
export function readPack(text: string, own: Template[]): Checked<ImportItem[]> {
  const v = parsePack(text);
  if (!v.ok) return v;
  const taken = new Set([...BUILT_IN, ...own].map((t) => t.id));
  const items = v.value.presets.map((p) => {
    const rule = v.value.rules.find((r) => r.id === p.rule.id && r.version === p.rule.version)!;
    let id = `own-${p.id}`;
    for (let n = 2; taken.has(id); n++) id = `own-${p.id}-${n}`;
    taken.add(id);
    const rules = rulesOfDefinition(rule);
    const template: Template = {
      id, name: p.name, ...(p.localName ? { localName: p.localName } : {}), ...(p.keywords?.length ? { keywords: [...p.keywords] } : {}),
      ...(p.jurisdiction ? { country: p.jurisdiction } : {}), builtIn: false, version: rule.version, rules, terms: [...p.terms],
      ...(p.depositInsurance ? { insured: { limit: Number(p.depositInsurance.limit), currency: p.depositInsurance.currency } } : {}),
      note: [p.note, ...(rule.limitations ?? [])].filter(Boolean).join(' '),
      origin: { ruleId: rule.id, ruleVersion: rule.version, status: rule.status, sources: rule.sources ?? [] }
    };
    const sameAs = [...BUILT_IN, ...own].find((t) => sameRules(t.rules, rules))?.name;
    const failedExamples = runExamples(rule).filter((c) => !c.ok).length;
    return { presetId: p.id, template, rule, failedExamples, ...(sameAs ? { sameAs } : {}) };
  });
  return { ok: true, value: items };
}
