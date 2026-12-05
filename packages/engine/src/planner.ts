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
import { maturityOf, type Deposit } from './interest.ts';
import { accessOf, type Rules } from './rules.ts';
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
  amount: Decimal;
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
  impact: sim.financialImpact, availableOn: sim.availableOn, partial, simulation: sim,
  reason: [
    `break ${partial ? `${amountText(sim.amount)} of it` : 'it'} early`,
    sim.interestForfeited.gt(0) ? `gives up ${amountText(sim.interestForfeited)} of interest earned` : 'keeps the interest earned',
    ...sim.penalties.map((p) => `${p.label.toLowerCase()} ${amountText(p.amount)}`),
    ...(sim.availableOn > sim.date ? [`arrives ${sim.availableOn}`] : [])
  ].join('; ')
});

/** The smallest amount ≥ `want` a partial withdrawal may take, or undefined when it can't be partial. */
function partialAmount(o: Option, want: Decimal): Decimal | undefined {
  const pa = accessOf(o.source.rules).partial;
  const whole = dec(o.source.deposit.principal);
  if (!pa || !want.isPositive() || want.gte(whole)) return undefined;
  let x = want;
  if (pa.increment) {
    const step = dec(pa.increment);
    x = x.div(step).ceil().times(step);
  }
  if (pa.minAmount && x.lt(dec(pa.minAmount))) x = dec(pa.minAmount);
  if (pa.minRemaining && whole.minus(x).lt(dec(pa.minRemaining))) return undefined;
  return x.lt(whole) ? x : undefined;
}

function finish(steps: PlanStep[], need: Decimal, by: string, title: string): Plan {
  const covered = sum(steps.map((s) => s.amount));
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
    free.push({ kind: 'cash', id: c.id, label: c.label ?? 'Cash', amount: dec(c.amount), cost: ZERO, impact: ZERO, availableOn: req.today, partial: false, reason: 'cash outside deposits' });
  const options: Option[] = [];
  for (const s of mine) {
    const due = maturityOf(s.deposit);
    const label = s.label ?? s.deposit.id;
    if (due <= req.today) {
      free.push({ kind: 'matured', id: s.deposit.id, label, amount: dec(s.deposit.principal), cost: ZERO, impact: ZERO, availableOn: req.today, partial: false, reason: `matured on ${due}` });
      continue;
    }
    if (due <= req.by) {
      free.push({ kind: 'maturing', id: s.deposit.id, label, amount: dec(s.deposit.principal), cost: ZERO, impact: ZERO, availableOn: due, partial: false, reason: `matures on ${due}, in time` });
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
      out.push({ ...s, amount, partial: amount.lt(s.amount) });
      left = left.minus(amount);
    }
    return out;
  };
  const freeTotal = sum(free.map((s) => s.amount));
  const freePart = takeFree(free, need);
  if (freeTotal.gte(need)) {
    return { best: finish(freePart, need, req.by, 'Without breaking anything'), alternatives: [], notes };
  }

  // 2. Break deposits: the cheapest combination that covers the rest.
  const rest = need.minus(freeTotal);
  const candidates = options
    .slice()
    .sort((a, b) => a.full.costNow.div(a.full.amount).cmp(b.full.costNow.div(b.full.amount)))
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
      const fullTotal = sum(chosen.map((o) => o.full.amount));
      if (fullTotal.lt(rest)) continue;
      // Break all fully, or all but one fully and the one partly (just what is still needed).
      let best = finish([...freePart, ...chosen.map((o) => stepOf(o, o.full, false))], need, req.by, '');
      for (const o of chosen) {
        const others = sum(chosen.filter((x) => x !== o).map((x) => x.full.amount));
        const want = rest.minus(others);
        const x = partialAmount(o, want);
        if (!x) continue;
        const sim = simulateWithdrawal(o.source.deposit, o.source.rules, { date: req.today, amount: x });
        if (!sim.allowed || sim.availableOn > req.by) continue;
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
