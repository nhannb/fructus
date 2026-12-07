import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byFor, dec, partialForProceeds, planWithdrawal, simulateWithdrawal, type Deposit, type PlanSource, type Rules } from './index.ts';

const today = '2026-12-05';
const by = '2026-12-12';
const simple: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'maturity', taxPct: 0, early: { kind: 'demand', rate: 0.1 } };
const dep = (id: string, principal: number, ratePct: number, start: string, months: number, currency = 'VND'): Deposit =>
  ({ id, principal, ratePct, start, months, currency });
const src = (d: Deposit, rules: Rules = simple, label = d.id): PlanSource => ({ deposit: d, rules, label });
const n = (x: { toString(): string }) => Number(x.toString());

test('cash first: nothing is broken when cash and matured deposits cover the need', () => {
  const r = planWithdrawal(
    [src(dep('old', 50_000_000, 5, '2025-11-01', 12)), src(dep('run', 100_000_000, 5.5, '2026-06-01', 12))],
    [{ id: 'cash', currency: 'VND', amount: '30000000' }],
    { need: '60000000', currency: 'VND', today, by });
  assert.equal(r.best.title, 'Without breaking anything');
  assert.deepEqual(r.best.steps.map((s) => [s.kind, s.id, n(s.amount)]), [['cash', 'cash', 30_000_000], ['matured', 'old', 30_000_000]]);
  assert.equal(n(r.best.cost), 0);
  assert.equal(r.best.feasible, true);
});

test('a deposit maturing in time costs nothing and is used before breaking anything', () => {
  const r = planWithdrawal([src(dep('soon', 40_000_000, 5, '2025-12-10', 12)), src(dep('run', 100_000_000, 5.5, '2026-06-01', 12))], [],
    { need: '40000000', currency: 'VND', today, by });
  assert.deepEqual(r.best.steps.map((s) => [s.kind, s.availableOn]), [['maturing', '2026-12-10']]);
});

test('a lower rate is not cheaper to break: the plan compares what each withdrawal gives up', () => {
  // A: 4% but a 2,000,000 break fee. B: 6%, no fee; B has earned more, but breaking it costs less.
  const a = src(dep('A-low-rate', 100_000_000, 4, '2026-09-01', 12), { ...simple, penalties: [{ basis: 'fixed', amount: '2000000' }] });
  const b = src(dep('B-high-rate', 100_000_000, 6, '2026-09-01', 12));
  const r = planWithdrawal([a, b], [], { need: '80000000', currency: 'VND', today, by });
  assert.equal(r.best.steps[0].id, 'B-high-rate');
  assert.ok(r.best.cost.lt(r.alternatives.find((p) => p.steps.some((s) => s.id === 'A-low-rate'))!.cost));
});

test('partial withdrawal where the contract allows it: only what is needed, the rest keeps earning', () => {
  const partial: Rules = { ...simple, access: { early: 'allowed', partial: { increment: '1000000', minRemaining: '10000000' } } };
  const r = planWithdrawal([src(dep('P', 100_000_000, 6, '2026-06-01', 12), partial)], [{ id: 'cash', currency: 'VND', amount: '5500000' }],
    { need: '30000000', currency: 'VND', today, by });
  const brk = r.best.steps.find((s) => s.kind === 'break')!;
  assert.equal(brk.partial, true);
  assert.ok(brk.proceeds.gte(24_500_000), 'partial withdrawal proceeds cover the remaining need');
  assert.equal(r.best.covered.gte(30_000_000), true, 'the plan covers the need after interest and fees');
  assert.equal(r.best.feasible, true);
});

test('several smaller deposits against one large one: the cheaper mix wins, the alternatives are shown', () => {
  const big = src(dep('big', 200_000_000, 6, '2026-01-01', 24), { ...simple, early: { kind: 'none' } });
  const s1 = src(dep('small-1', 30_000_000, 5, '2026-11-01', 12));
  const s2 = src(dep('small-2', 30_000_000, 5, '2026-11-15', 12));
  const r = planWithdrawal([big, s1, s2], [], { need: '55000000', currency: 'VND', today, by });
  assert.deepEqual(r.best.steps.map((s) => s.id).sort(), ['small-1', 'small-2'], 'two young deposits give up little');
  assert.ok(r.alternatives.some((p) => p.title === 'Fewest withdrawals' && p.steps.length === 1 && p.steps[0].id === 'big'));
  assert.ok(r.best.cost.lt(r.alternatives[0].cost));
});

test('locked deposits, minimum holding and notice too long are left out, with the reason', () => {
  const locked = src(dep('locked', 100_000_000, 5, '2026-06-01', 12), { ...simple, access: { early: 'not-allowed' } });
  const notice = src(dep('notice', 100_000_000, 5, '2026-06-01', 12), { ...simple, access: { early: 'allowed', noticeDays: 31 } });
  const ok = src(dep('ok', 100_000_000, 5, '2026-06-01', 12));
  const r = planWithdrawal([locked, notice, ok], [], { need: '50000000', currency: 'VND', today, by });
  assert.deepEqual(r.best.steps.map((s) => s.id), ['ok']);
  assert.ok(r.notes.some((x) => x.startsWith('locked can') && /no withdrawal before maturity/.test(x)));
  assert.ok(r.notes.some((x) => x.startsWith('notice needs notice') && x.includes('2027-01-05')));
});

test('not enough: everything that can be raised, the shortfall, and other currencies are never counted', () => {
  const r = planWithdrawal([src(dep('a', 10_000_000, 5, '2026-06-01', 12)), src(dep('usd', 50_000, 5, '2026-06-01', 12, 'USD'))],
    [{ id: 'usd-cash', currency: 'USD', amount: '1000' }], { need: '50000000', currency: 'VND', today, by });
  assert.equal(r.best.feasible, false);
  const expected = simulateWithdrawal(dep('a', 10_000_000, 5, '2026-06-01', 12), simple, { date: today }).proceeds;
  assert.equal(n(r.best.covered), n(expected));
  assert.equal(n(r.best.shortfall), 50_000_000 - n(expected));
  assert.ok(r.notes.some((x) => /2 source\(s\) in other currencies/.test(x)));
});

test('a break fee that reduces principal counts only its net proceeds toward the need', () => {
  const charged = src(dep('charged', 100_000_000, 5, '2026-06-01', 12), {
    ...simple, penalties: [{ basis: 'fixed', amount: '20000000' }]
  });
  const r = planWithdrawal([charged], [], { need: '90_000_000', currency: 'VND', today, by });
  assert.equal(r.best.feasible, false);
  assert.ok(r.best.covered.lt(90_000_000));
  assert.ok(r.best.shortfall.gt(0));
  assert.equal(n(r.best.covered), n(r.best.steps[0].proceeds));
});

test('timing note: a deposit maturing just after the day; urgency presets', () => {
  const r = planWithdrawal([src(dep('jan', 100_000_000, 5, '2026-01-01', 12))], [], { need: '10000000', currency: 'VND', today, by });
  assert.ok(r.notes.some((x) => /matures on 2027-01-01, 20 days after/.test(x)));
  assert.equal(byFor(today, 'week'), '2026-12-12');
  assert.throws(() => planWithdrawal([], [], { need: '0', currency: 'VND', today, by }), RangeError);
});

test('invariant: planning changes nothing', () => {
  const d = Object.freeze(dep('x', 100_000_000, 5, '2026-06-01', 12));
  const rules = Object.freeze(structuredClone(simple));
  const before = JSON.stringify([d, rules]);
  planWithdrawal([{ deposit: d, rules }], [], { need: '1000', currency: 'VND', today, by });
  assert.equal(JSON.stringify([d, rules]), before);
});

test('a partial withdrawal is the smallest amount whose proceeds cover what is wanted, found in a few simulations', () => {
  const d = dep('p', 100_000_000, 6, '2026-06-01', 12);
  const shapes: Rules['penalties'][] = [[], [{ basis: 'fixed', amount: '250000' }], [{ basis: 'withdrawn-pct', pct: 0.7 }],
    [{ basis: 'fixed', amount: '100000' }, { basis: 'withdrawn-pct', pct: 1 }, { basis: 'annualized-bps', bps: 150 }]];
  for (const penalties of shapes)
    for (const partial of [{}, { increment: '1000000' }, { minAmount: '5000000', minRemaining: '10000000' }])
      for (const want of [1, 3_456_789, 37_123_457, 80_000_000]) {
        const rules: Rules = { ...simple, taxPct: 5, access: { early: 'allowed', partial }, penalties };
        let calls = 0;
        const counted: typeof simulateWithdrawal = (...a) => { calls++; return simulateWithdrawal(...a); };
        const sim = partialForProceeds(d, rules, today, dec(want), counted);
        const what = `${JSON.stringify(penalties)} ${JSON.stringify(partial)} ${want}`;
        assert.ok(calls <= 8, `${calls} simulations: ${what}`);
        if (!sim) continue;
        assert.ok(sim.proceeds.gte(want), what);
        const step = dec(partial.increment ?? '1');
        const below = simulateWithdrawal(d, rules, { date: today, amount: sim.amount.minus(step) });
        const minimum = dec((partial as { minAmount?: string }).minAmount ?? '1');
        assert.ok(sim.amount.minus(step).lt(minimum) || !below.allowed || below.proceeds.lt(want), `one step less would do: ${what}`);
      }
  const rules: Rules = { ...simple, access: { early: 'allowed', partial: { minRemaining: '10000000' } } };
  assert.equal(partialForProceeds(d, rules, today, dec(95_000_000)), undefined, 'more than may be taken: none');
  assert.equal(partialForProceeds(d, simple, today, dec(1_000)), undefined, 'no partial withdrawals in the contract: none');
});
