// The rules editor's JSON view: the rule file format (docs/rule-schema) without a rule's id, name and other product
// details, so what is copied here pastes into a rule pack and a rule from a pack pastes here.
import { definitionOfRules, rulesOfDefinition, validateRule, type Rules } from '@fructus/engine';

/** Fields of a rule definition that say what the product is, not how it pays: dropped from the JSON view. */
const META = ['id', 'version', 'name', 'status', 'description', 'sources', 'limitations', 'examples', 'localName', 'keywords', 'terms',
  'depositInsurance', 'note'] as const;

export function rulesToJson(r: Rules): string {
  const d: Record<string, unknown> = { ...definitionOfRules(r, { id: 'custom', version: 1, name: 'Custom' }) };
  for (const k of META) delete d[k];
  return JSON.stringify(d, null, 2);
}

/**
 * Rules from pasted JSON: the rules alone (as rulesToJson writes them), a whole rule from a pack, or a pack of one
 * rule. Checked like an imported pack; a rule's product details are ignored.
 */
export function rulesFromJson(text: string): { ok: true; rules: Rules } | { ok: false; errors: string[] } {
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`Not JSON: ${(e as Error).message}`] };
  }
  if (x && typeof x === 'object' && !Array.isArray(x) && 'rules' in x) {
    const rules = (x as { rules: unknown }).rules;
    if (!Array.isArray(rules) || rules.length !== 1) return { ok: false, errors: ['A pack here must hold exactly one rule'] };
    x = rules[0];
  }
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { ok: false, errors: ['An object, like {"calculation": …, "earlyWithdrawal": …}'] };
  const checked = validateRule({ id: 'custom', version: 1, name: 'Custom', status: 'community', ...x });
  if (!checked.ok) return { ok: false, errors: checked.errors.map((e) => e.replace(/^rule\./, '')) };
  return { ok: true, rules: rulesOfDefinition(checked.value) };
}
