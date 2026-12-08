// The emergency withdrawal planner: "I need this much by this day: where should it come from?" A recommendation
// built on simulateWithdrawal; it executes nothing and changes nothing.
//
// It takes money that costs nothing first (cash, matured deposits, deposits maturing by the day), then breaks
// deposits, choosing the combination that gives up the least: the interest already earned that would be lost plus
// the contract's charges (costNow), ties broken by the impact against holding to maturity. A lower rate doesn't make a
// deposit cheaper to break. It respects locked deposits, minimum holding periods, notice, partial-withdrawal rules and
// currency: only money in the currency needed counts.
import { addDays, daysBetween } from './dates.ts';
import { amountText, dec, sum, ZERO, type Decimal, type DecimalLike } from './decimal.ts';
import { maturityOf, principalOf, type Deposit } from './interest.ts';
import { accessOf, roundingOf, type Rules } from './rules.ts';
import { simulateWithdrawal, type WithdrawalSimulation } from './withdrawal.ts';

export interface PlanSource {
  deposit: Deposit;
  rules: Rules;
  /** How the plan names it (the bank). */
  label?: string;
}

export interface PlanCash {
  id: string;
  currency: string;
  amount: DecimalLike;
  label?: string;
}

export interface PlanRequest {
  need: DecimalLike;
  currency: string;
  today: string;
  /** The money must be in hand by this day. */
  by: string;
}

export interface PlanStep {
  kind: 'cash' | 'matured' | 'maturing' | 'break';
  id: string;
  label: string;
  /** Principal withdrawn (or cash source amount). */
  amount: Decimal;
  /** Net cash available from this step after interest paid and charges. */
  proceeds: Decimal;
  /** Interest given up of what was earned, plus charges. 0 for money that costs nothing. */
  cost: Decimal;
  /** Against holding to maturity: interest reduction plus charges. */
  impact: Decimal;
  availableOn: string;
  partial: boolean;
  reason: string;
  simulation?: WithdrawalSimulation;
}

export interface Plan {
  steps: PlanStep[];
  covered: Decimal;
  shortfall: Decimal;
  cost: Decimal;
  impact: Decimal;
  /** Everything needed, in hand by the day. */
  feasible: boolean;
  /** Which kind of plan: the cheapest, the fewest withdrawals, one deposit only. */
  title: string;
}

export interface PlanResult {
  best: Plan;
  alternatives: Plan[];
  /** What was left out and why, and timing worth knowing. */
  notes: string[];
}

interface Option {
  source: PlanSource;
  full: WithdrawalSimulation;
}

const MAX_BREAKS = 4;
const MAX_CANDIDATES = 14;

const stepOf = (o: Option, sim: WithdrawalSimulation, partial: boolean): PlanStep => ({
  kind: 'break', id: o.source.deposit.id, label: o.source.label ?? o.source.deposit.id, amount: sim.amount, cost: sim.costNow,
  proceeds: sim.proceeds, impact: sim.financialImpact, availableOn: sim.availableOn, partial, simulation: sim,
  reason: [
    `break ${partial ? `${amountText(sim.amount)} of it` : 'it'} early`,
    sim.interestForfeited.gt(0) ? `gives up ${amountText(sim.interestForfeited)} of interest earned` : 'keeps the interest earned',
    ...sim.penalties.map((p) => `${p.label.toLowerCase()} ${amountText(p.amount)}`),
    ...(sim.availableOn > sim.date ? [`arrives ${sim.availableOn}`] : [])
  ].join('; ')
});

/**
 * The smallest allowed partial withdrawal of a deposit whose net proceeds reach `want`, or undefined when none does.
 * Amounts go in steps of the contract's increment, else of the smallest unit the rules round to.
 *
 * Net proceeds rise almost linearly with the amount (early interest and percentage charges are proportional, fixed
 * charges a constant), so interpolating between the closest amounts known to fall short and to suffice lands within a
 * step or two of the answer: about 3 to 5 simulations, where halving the range would take about 27 for a deposit of
 * 100,000,000 in whole units. After a few rounds it halves instead, so an odd charge structure is still exact.
 * `simulate` is replaceable so tests can count the simulations.
 */
export function partialForProceeds(deposit: Deposit, rules: Rules, date: string, want: Decimal,
  simulate: typeof simulateWithdrawal = simulateWithdrawal): WithdrawalSimulation | undefined {
  const pa = accessOf(rules).partial;
  if (!pa || !want.isPositive() || want.isZero()) return undefined;
  const whole = principalOf(deposit);
  const step = pa.increment ? dec(pa.increment) : dec(1).div(dec(10).pow(roundingOf(rules).decimals));
  const maxAmount = minDecimal(whole.minus(step), whole.minus(pa.minRemaining ?? 0));
  let loU = (pa.minAmount ? dec(pa.minAmount) : step).div(step).ceil().minus(1); // known to fall short (below the minimum)
  let hiU = maxAmount.div(step).floor();
  if (hiU.lte(loU)) return undefined;
  const at = (units: Decimal) => simulate(deposit, rules, { date, amount: step.times(units) });
  const enough = (sim: WithdrawalSimulation) => sim.allowed && sim.proceeds.gte(want);
  let hiS = at(hiU);
  if (!enough(hiS)) return undefined;
  // The other point to interpolate from: the last amount that fell short, or nothing withdrawn at first.
  let loX = ZERO;
  let loY = ZERO;
  for (let round = 0; hiU.minus(loU).gt(1); round++) {
    let u: Decimal;
    if (round < 6 && hiS.proceeds.gt(loY)) {
      u = loX.plus(want.minus(loY).times(hiU.minus(loX)).div(hiS.proceeds.minus(loY))).ceil();
      if (u.gte(hiU)) u = hiU.minus(1); // the guess is already known to suffice: check one step below
      if (u.lte(loU)) u = loU.plus(1);
    } else {
      u = loU.plus(hiU).div(2).floor();
    }
    const sim = at(u);
    if (enough(sim)) {
      hiU = u;
      hiS = sim;
    } else {
      loU = u;
      if (sim.allowed) {
        loX = u;
        loY = sim.proceeds;
      }
    }
  }
  return hiS;
}

const minDecimal = (a: Decimal, b: Decimal): Decimal => (a.lte(b) ? a : b);

function finish(steps: PlanStep[], need: Decimal, by: string, title: string): Plan {
  const covered = sum(steps.map((s) => s.proceeds));
  const shortfall = covered.gte(need) ? ZERO : need.minus(covered);
  return {
    steps, covered, shortfall, title,
    cost: sum(steps.map((s) => s.cost)),
    impact: sum(steps.map((s) => s.impact)),
    feasible: shortfall.isZero() && steps.every((s) => s.availableOn <= by)
  };
}

const better = (a: Plan, b: Plan) =>
  Number(b.feasible) - Number(a.feasible) || a.shortfall.cmp(b.shortfall) || a.cost.cmp(b.cost) || a.impact.cmp(b.impact) || a.steps.length - b.steps.length;

export function planWithdrawal(sources: PlanSource[], cash: PlanCash[], req: PlanRequest): PlanResult {
  const need = dec(req.need);
  if (!need.isPositive() || need.isZero()) throw new RangeError('The amount needed must be above 0.');
  if (req.by < req.today) throw new RangeError('The day needed is in the past.');
  const notes: string[] = [];
  const mine = sources.filter((s) => s.deposit.currency === req.currency);
  const elsewhere = sources.length - mine.length + cash.filter((c) => c.currency !== req.currency).length;
  if (elsewhere) notes.push(`${elsewhere} source(s) in other currencies are left out: converting is up to you.`);

  // 1. Money that costs nothing, soonest first.
  const free: PlanStep[] = [];
  for (const c of cash.filter((x) => x.currency === req.currency && dec(x.amount).gt(0)))
    free.push({ kind: 'cash', id: c.id, label: c.label ?? 'Cash', amount: dec(c.amount), proceeds: dec(c.amount), cost: ZERO, impact: ZERO, availableOn: req.today, partial: false, reason: 'cash outside deposits' });
  const options: Option[] = [];
  for (const s of mine) {
    const due = maturityOf(s.deposit);
    const label = s.label ?? s.deposit.id;
    if (due <= req.today) {
      free.push({ kind: 'matured', id: s.deposit.id, label, amount: principalOf(s.deposit), proceeds: principalOf(s.deposit), cost: ZERO, impact: ZERO, availableOn: req.today, partial: false, reason: `matured on ${due}` });
      continue;
    }
    if (due <= req.by) {
      free.push({ kind: 'maturing', id: s.deposit.id, label, amount: principalOf(s.deposit), proceeds: principalOf(s.deposit), cost: ZERO, impact: ZERO, availableOn: due, partial: false, reason: `matures on ${due}, in time` });
      continue;
    }
    if (s.deposit.start > req.today) continue;
    const full = simulateWithdrawal(s.deposit, s.rules, { date: req.today });
    if (!full.allowed) {
      notes.push(`${label} can't be used: ${full.refusals.join(' ')}`);
      continue;
    }
    if (full.availableOn > req.by) {
      notes.push(`${label} needs notice: money would arrive ${full.availableOn}, after ${req.by}.`);
      continue;
    }
    options.push({ source: s, full });
    if (daysBetween(req.by, due) <= 30) notes.push(`${label} matures on ${due}, ${daysBetween(req.by, due)} days after you need the money: waiting until then would cost nothing.`);
  }
  free.sort((a, b) => a.availableOn.localeCompare(b.availableOn));

  // Free money alone, taking only what is needed.
  const takeFree = (steps: PlanStep[], want: Decimal) => {
    const out: PlanStep[] = [];
    let left = want;
    for (const s of steps) {
      if (!left.isPositive() || left.isZero()) break;
      const amount = s.amount.gt(left) ? left : s.amount;
      out.push({ ...s, amount, proceeds: amount, partial: amount.lt(s.amount) });
      left = left.minus(amount);
    }
    return out;
  };
  const freeTotal = sum(free.map((s) => s.proceeds));
  const freePart = takeFree(free, need);
  if (freeTotal.gte(need)) {
    return { best: finish(freePart, need, req.by, 'Without breaking anything'), alternatives: [], notes };
  }

  // 2. Break deposits: the cheapest combination that covers the rest.
  const rest = need.minus(freeTotal);
  const withProceeds = options.filter((o) => o.full.proceeds.isPositive());
  for (const o of options.filter((x) => !x.full.proceeds.isPositive()))
    notes.push(`${o.source.label ?? o.source.deposit.id} would not return money after charges.`);
  const candidates = withProceeds
    .slice()
    .sort((a, b) => a.full.costNow.div(a.full.proceeds).cmp(b.full.costNow.div(b.full.proceeds)))
    .slice(0, MAX_CANDIDATES);
  if (options.length > MAX_CANDIDATES) notes.push(`Only the ${MAX_CANDIDATES} cheapest deposits to break were compared.`);
  const plans: Plan[] = [];
  const subsets = (n: number, k: number): number[][] => {
    const out: number[][] = [];
    const walk = (start: number, acc: number[]) => {
      if (acc.length === k) return void out.push(acc);
      for (let i = start; i < n; i++) walk(i + 1, [...acc, i]);
    };
    walk(0, []);
    return out;
  };
  for (let k = 1; k <= Math.min(MAX_BREAKS, candidates.length); k++) {
    for (const idx of subsets(candidates.length, k)) {
      const chosen = idx.map((i) => candidates[i]);
      const fullTotal = sum(chosen.map((o) => o.full.proceeds));
      if (fullTotal.lt(rest)) continue;
      // Break all fully, or all but one fully and the one partly (just what is still needed).
      let best = finish([...freePart, ...chosen.map((o) => stepOf(o, o.full, false))], need, req.by, '');
      for (const o of chosen) {
        const others = sum(chosen.filter((x) => x !== o).map((x) => x.full.proceeds));
        const want = rest.minus(others);
        // A part can only help when the whole deposit would bring more than is still needed.
        if (want.gte(o.full.proceeds)) continue;
        const sim = partialForProceeds(o.source.deposit, o.source.rules, o.full.date, want);
        if (!sim || sim.availableOn > req.by) continue;
        const p = finish([...freePart, ...chosen.filter((y) => y !== o).map((y) => stepOf(y, y.full, false)), stepOf(o, sim, true)], need, req.by, '');
        if (better(p, best) < 0) best = p;
      }
      plans.push(best);
    }
  }

  if (!plans.length) {
    // Not enough even breaking everything that can be broken: the most it can raise, and the gap.
    const all = [...freePart, ...candidates.map((o) => stepOf(o, o.full, false))];
    notes.push('Even with everything that can be withdrawn in time, it is not enough.');
    return { best: finish(all, need, req.by, 'As much as possible'), alternatives: [], notes };
  }
  plans.sort(better);
  const best = { ...plans[0], title: 'Lowest cost' };
  const breaks = (p: Plan) => p.steps.filter((s) => s.kind === 'break').length;
  const fewest = plans.filter((p) => p !== plans[0]).sort((a, b) => breaks(a) - breaks(b) || better(a, b))[0];
  const alternatives: Plan[] = [];
  if (fewest && breaks(fewest) < breaks(best)) alternatives.push({ ...fewest, title: 'Fewest withdrawals' });
  const single = plans.filter((p) => breaks(p) === 1 && p !== plans[0]).sort(better)[0];
  if (single && !alternatives.some((a) => a.steps === single.steps)) alternatives.push({ ...single, title: 'One deposit only' });
  const next = plans.find((p) => p !== plans[0] && !alternatives.some((a) => a.steps === p.steps));
  if (next) alternatives.push({ ...next, title: 'Next cheapest' });
  return { best, alternatives: alternatives.slice(0, 3), notes };
}

/** Days from `today` to `by` for a named urgency. */
export const URGENCY = { now: 0, week: 7, month: 30 } as const;
export const byFor = (today: string, urgency: keyof typeof URGENCY) => addDays(today, URGENCY[urgency]);
