// The playground: the real @fructus/engine in a page, no other calculation code. One rule is being edited; the form and
// the JSON are two views of it. Valid JSON replaces it; invalid JSON shows its errors and the last valid rule stays.
import {
  BUILT_IN_RULES, calculate, parsePack, RULE_SCHEMA_VERSION, rulesOfDefinition, runExamples, validateRule, type CalculationResult, type Decimal,
  type RuleDefinition
} from '@fructus/engine';

const form = document.querySelector<HTMLFormElement>('#form')!;
const out = document.querySelector<HTMLElement>('#out')!;
const json = document.querySelector<HTMLTextAreaElement>('#json')!;
const jsonState = document.querySelector<HTMLElement>('#jsonState')!;
const jsonErrors = document.querySelector<HTMLOutputElement>('#jsonErrors')!;
const field = <T extends HTMLElement = HTMLInputElement>(name: string) => form.elements.namedItem(name) as unknown as T;

let library: RuleDefinition[] = [...BUILT_IN_RULES];
let rule: RuleDefinition = structuredClone(library.find((r) => r.id === 'vn-maturity')!);
const key = (r: RuleDefinition) => `${r.id}@${r.version}`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (d: Decimal) => {
  const [i, f] = d.toFixed().split('.');
  return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${f ? `.${f}` : ''}`;
};

function fillLists(selected = key(rule)) {
  const options = library
    .map((r) => `<option value="${esc(key(r))}">${esc(`${r.jurisdiction ?? 'Generic'} · ${r.name}`)} (v${r.version}, ${r.status})</option>`)
    .join('');
  const compare = field<HTMLSelectElement>('compare').value;
  field<HTMLSelectElement>('rule').innerHTML = options;
  field<HTMLSelectElement>('compare').innerHTML = `<option value="">(none)</option>${options}`;
  field<HTMLSelectElement>('rule').value = selected;
  field<HTMLSelectElement>('compare').value = compare;
}

/** The form's rule fields from the rule. */
function toForm(r: RuleDefinition) {
  const c = r.calculation;
  field<HTMLSelectElement>('compounding').value = c.method === 'simple-interest' ? 'simple' : c.compounding!;
  field<HTMLSelectElement>('dayCount').value = c.dayCount;
  field<HTMLSelectElement>('payout').value = c.payout;
  field('taxPct').value = String(r.tax.withheldPct);
  field('decimals').value = String(r.rounding.decimals);
  field<HTMLSelectElement>('mode').value = r.rounding.mode;
  field<HTMLSelectElement>('access').value = r.access?.early ?? 'allowed';
}

/** The rule with the form's fields applied. */
function fromForm(r: RuleDefinition): RuleDefinition {
  const next = structuredClone(r);
  const comp = field<HTMLSelectElement>('compounding').value;
  next.calculation = {
    method: comp === 'simple' ? 'simple-interest' : 'compound-interest',
    ...(comp === 'simple' ? {} : { compounding: comp as NonNullable<RuleDefinition['calculation']['compounding']> }),
    dayCount: field<HTMLSelectElement>('dayCount').value as RuleDefinition['calculation']['dayCount'],
    payout: field<HTMLSelectElement>('payout').value as RuleDefinition['calculation']['payout']
  };
  next.tax = { withheldPct: Number(field('taxPct').value) || 0 };
  next.rounding = { decimals: Math.round(Number(field('decimals').value) || 0), mode: field<HTMLSelectElement>('mode').value as RuleDefinition['rounding']['mode'] };
  const early = field<HTMLSelectElement>('access').value as 'allowed' | 'not-allowed';
  if (early === 'not-allowed') next.access = { ...(next.access ?? {}), early };
  else if (next.access) {
    next.access = { ...next.access, early };
    if (Object.keys(next.access).length === 1) delete next.access;
  }
  return next;
}

function showJson() {
  json.value = JSON.stringify(rule, null, 2);
  setJsonState(true, []);
}

/** The rule's own worked examples, recalculated by the engine (runExamples): which no longer give the figures written in them. */
function staleExamples(r: RuleDefinition): string[] {
  try {
    return runExamples(r).filter((c) => !c.ok).map((c) => `examples[${c.index}].expect.${c.figure}: the rule now gives ${c.actual}, the example says ${c.expected}`);
  } catch (err) {
    return [`examples: ${(err as Error).message}`];
  }
}

function setJsonState(ok: boolean, errors: string[]) {
  const stale = ok ? staleExamples(rule) : [];
  jsonState.textContent = ok ? (stale.length ? 'valid · examples to update' : 'valid') : `${errors.length} error${errors.length === 1 ? '' : 's'}`;
  jsonState.className = ok ? 'tag' : 'tag bad';
  jsonErrors.innerHTML = [
    ...errors.slice(0, 12).map((e) => `<div class="error">${esc(e)}</div>`),
    ...stale.map((e) => `<div class="note">${esc(e)}</div>`)
  ].join('');
}

function run(def: RuleDefinition): CalculationResult {
  const v = (n: string) => field(n).value.trim();
  return calculate(
    { id: 'playground', principal: v('principal').replace(/[,_\s]/g, ''), ratePct: v('ratePct'), start: v('start'), months: Number(v('months')), currency: v('currency').toUpperCase() },
    rulesOfDefinition(def),
    v('asOf')
  );
}

const card = (k: string, v: string, s = '') => `<div class="card"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;

function render() {
  let c: CalculationResult;
  try {
    c = run(rule);
  } catch (e) {
    out.innerHTML = `<p class="error">${esc((e as Error).message)}</p>`;
    return;
  }
  const cur = esc(c.currency);
  const other = library.find((r) => key(r) === field<HTMLSelectElement>('compare').value);
  let compare = '';
  if (other) {
    try {
      const o = run(other);
      const row = (label: string, a: Decimal, b: Decimal) =>
        `<tr><td>${label}</td><td class="n">${fmt(a)}</td><td class="n">${fmt(b)}</td><td class="n">${fmt(b.minus(a))}</td></tr>`;
      compare = `<h2>Compared with ${esc(other.name)}</h2><div class="table"><table>
        <thead><tr><th></th><th class="n">This rule</th><th class="n">${esc(other.name)}</th><th class="n">Difference</th></tr></thead><tbody>
        ${row('Expected interest, net', c.expected.net, o.expected.net)}
        ${row('Accrued interest, gross', c.accrued.gross, o.accrued.gross)}
        ${row('Early withdrawal, net', c.earlyWithdrawal.net, o.earlyWithdrawal.net)}
        ${row('APY %', c.apyPct.toDecimalPlaces(4), o.apyPct.toDecimalPlaces(4))}
        </tbody></table></div>`;
    } catch (e) {
      compare = `<p class="error">${esc((e as Error).message)}</p>`;
    }
  }
  out.innerHTML = `
    <p><strong>${esc(rule.name)}</strong> <span class="tag">${esc(key(rule))}</span> <span class="tag">${esc(rule.status)}</span></p>
    <div class="cards">
      ${card(`Expected interest (${cur})`, fmt(c.expected.net), `gross ${fmt(c.expected.gross)}, tax ${fmt(c.expected.tax)}`)}
      ${card(`Accrued to ${c.accrued.through}`, fmt(c.accrued.gross), `net ${fmt(c.accrued.net)} · a projection, not received`)}
      ${card('At maturity', fmt(c.expectedMaturityAmount), `${c.maturity} · ${c.daysLeft} days left of ${c.termDays}`)}
      ${card(`If withdrawn on ${c.earlyWithdrawal.through}`, c.earlyWithdrawal.allowed ? fmt(c.earlyWithdrawal.net) : 'not allowed',
        c.earlyWithdrawal.allowed ? 'interest after tax; below 0 cuts principal' : `${fmt(c.earlyWithdrawal.net)} if the bank agreed`)}
      ${card('APY', `${c.apyPct.toDecimalPlaces(4).toFixed()}%`, `nominal ${c.ratePct.toFixed()}%`)}
    </div>
    <h2>Payments</h2>
    <div class="table"><table>
      <thead><tr><th>From</th><th>To</th><th class="n">Days</th><th class="n">Year fraction</th><th class="n">Exact</th><th class="n">Gross</th><th class="n">Tax</th><th class="n">Net</th></tr></thead>
      <tbody>${c.payments.map((p) => `<tr><td>${p.from}</td><td>${p.date}${p.final ? ' (maturity)' : ''}</td><td class="n">${p.days}</td>
        <td class="n">${p.yearFraction.toDecimalPlaces(8).toFixed()}</td><td class="n">${fmt(p.exact.toDecimalPlaces(6))}</td>
        <td class="n">${fmt(p.gross)}</td><td class="n">${fmt(p.tax)}</td><td class="n">${fmt(p.net)}</td></tr>`).join('')}</tbody>
    </table></div>
    <h2>Assumptions</h2>
    <ul>${c.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    ${rule.limitations?.length ? `<h2>Known limitations</h2><ul>${rule.limitations.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    ${compare}`;
}

// Form → rule → JSON (unless the JSON is being typed into).
form.addEventListener('input', (e) => {
  const name = (e.target as HTMLElement & { name?: string }).name;
  if (name === 'rule') {
    rule = structuredClone(library.find((r) => key(r) === field<HTMLSelectElement>('rule').value)!);
    toForm(rule);
    showJson();
  } else if (['compounding', 'dayCount', 'payout', 'taxPct', 'decimals', 'mode', 'access'].includes(name ?? '')) {
    rule = fromForm(rule);
    showJson();
  }
  render();
});
form.addEventListener('submit', (e) => e.preventDefault());

// JSON → rule → form, when it reads and validates.
json.addEventListener('input', () => {
  let x: unknown;
  try {
    x = JSON.parse(json.value);
  } catch (e) {
    setJsonState(false, [`Not JSON yet: ${(e as Error).message}`]);
    return;
  }
  const v = validateRule(x);
  if (!v.ok) {
    setJsonState(false, v.errors);
    return;
  }
  rule = v.value;
  setJsonState(true, []);
  toForm(rule);
  render();
});

document.querySelector('#copy')!.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(json.value);
  } catch {
    json.select();
  }
});

document.querySelector('#download')!.addEventListener('click', () => {
  const pack = {
    schemaVersion: RULE_SCHEMA_VERSION,
    ...(rule.jurisdiction ? { jurisdiction: rule.jurisdiction } : {}),
    rules: [rule],
    presets: [{ id: rule.id, name: rule.name, ...(rule.jurisdiction ? { jurisdiction: rule.jurisdiction } : {}), rule: { id: rule.id, version: rule.version }, terms: [12] }]
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`${JSON.stringify(pack, null, 2)}\n`], { type: 'application/json' }));
  a.download = `${rule.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

document.querySelector('#import')!.addEventListener('click', () => {
  const result = document.querySelector<HTMLOutputElement>('#importResult')!;
  const v = parsePack(document.querySelector<HTMLTextAreaElement>('#pack')!.value);
  if (!v.ok) {
    result.innerHTML = `<span class="error">${v.errors.map(esc).join('<br>')}</span>`;
    return;
  }
  const added = v.value.rules.filter((r) => !library.some((x) => key(x) === key(r)));
  library = [...library, ...added];
  if (added[0]) {
    rule = structuredClone(added[0]);
    toForm(rule);
    showJson();
  }
  fillLists();
  result.textContent = `Added ${added.length} rule(s)${added.length < v.value.rules.length ? '; the others were here already' : ''}. Nothing in the file was run.`;
  render();
});

field('asOf').value = new Intl.DateTimeFormat('en-CA').format(new Date());
fillLists();
toForm(rule);
showJson();
render();
