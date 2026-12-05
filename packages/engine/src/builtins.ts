// The built-in rule packs (rules/*.json), checked when loaded: an invalid built-in is a bug, so it throws.
import { validatePack, type RuleDefinition, type RulePack } from './rule-schema.ts';
import generic from '../rules/generic.json' with { type: 'json' };
import vn from '../rules/vn.json' with { type: 'json' };
import jp from '../rules/jp.json' with { type: 'json' };
import kr from '../rules/kr.json' with { type: 'json' };
import cn from '../rules/cn.json' with { type: 'json' };
import tw from '../rules/tw.json' with { type: 'json' };
import hk from '../rules/hk.json' with { type: 'json' };
import sg from '../rules/sg.json' with { type: 'json' };
import us from '../rules/us.json' with { type: 'json' };
import gb from '../rules/gb.json' with { type: 'json' };
import de from '../rules/de.json' with { type: 'json' };
import au from '../rules/au.json' with { type: 'json' };
import $in from '../rules/in.json' with { type: 'json' };

const RAW: unknown[] = [generic, vn, jp, kr, cn, tw, hk, sg, us, gb, de, au, $in];

export const BUILT_IN_PACKS: readonly RulePack[] = RAW.map((p, i) => {
  const v = validatePack(p);
  if (!v.ok) throw new Error(`Built-in rule pack ${i}: ${v.errors.join('; ')}`);
  return v.value;
});

export const BUILT_IN_RULES: readonly RuleDefinition[] = BUILT_IN_PACKS.flatMap((p) => p.rules);

/**
 * The newest version of each rule id, in the order the rules first appear. Older versions stay in the packs only so
 * that deposits made with them keep their figures; a list of products to choose from shows these.
 */
export function latestRules(rules: readonly RuleDefinition[] = BUILT_IN_RULES): RuleDefinition[] {
  const best = new Map<string, RuleDefinition>();
  for (const r of rules) if (!best.has(r.id) || best.get(r.id)!.version < r.version) best.set(r.id, r);
  return [...best.values()];
}

/** A rule by id and version from `rules` (the built-ins by default). */
export const findRule = (id: string, version: number, rules: readonly RuleDefinition[] = BUILT_IN_RULES) =>
  rules.find((r) => r.id === id && r.version === version);
