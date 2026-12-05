// Worked examples inside a rule definition (`examples[]`) are executable: each states a deposit and the figures the
// rule must produce for it. Running them checks a rule file against the engine, so a contributor's claim about a
// product ("100,000,000 VND at 5.5% for 12 months earns 5,500,000") is tested rather than trusted.
import { calculate } from './interest.ts';
import { rulesOfDefinition, type RuleDefinition, type RuleExample } from './rule-schema.ts';

/** The figures an example may state, as the engine names them. */
export type ExampleFigure = keyof RuleExample['expect'];

export interface ExampleCheck {
  /** `<rule id>@<version>`. */
  rule: string;
  /** Position of the example in the rule's `examples` list. */
  index: number;
  figure: ExampleFigure;
  expected: string;
  actual: string;
  ok: boolean;
}

/** The deposit an example describes, in the currency XXX ("no currency"): examples state amounts, not currencies. */
export const exampleDeposit = (e: RuleExample) =>
  ({ id: 'example', principal: e.principal, ratePct: e.ratePct, start: e.start, months: e.months, currency: 'XXX' });

/**
 * Runs every example of a validated rule and compares each stated figure with the engine's result, as decimal
 * strings (so "5500000" and "5500000.00" differ: state figures to the rule's rounding). Changes nothing.
 */
export function runExamples(rule: RuleDefinition): ExampleCheck[] {
  const out: ExampleCheck[] = [];
  const rules = rulesOfDefinition(rule);
  (rule.examples ?? []).forEach((e, index) => {
    const c = calculate(exampleDeposit(e), rules, e.asOf);
    const actual: Record<ExampleFigure, string> = {
      accruedGross: c.accrued.gross.toString(),
      expectedGross: c.expected.gross.toString(),
      expectedNet: c.expected.net.toString(),
      earlyWithdrawalNet: c.earlyWithdrawal.net.toString()
    };
    for (const [figure, expected] of Object.entries(e.expect) as [ExampleFigure, string][])
      out.push({ rule: `${rule.id}@${rule.version}`, index, figure, expected, actual: actual[figure], ok: actual[figure] === expected });
  });
  return out;
}
