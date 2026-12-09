// Screenshots for the documentation, taken from the preview (`npm run preview`) with headless Chrome, driven over the
// Chrome DevTools Protocol: no dependency beyond Node and Chrome. Each shot opens a view or dialog the way a user
// would (clicking by visible text), then captures one element at 2× scale into docs/images/.
//
//   npm run screenshots              all shots
//   npm run screenshots -- planner   only the shots whose name contains "planner"
//
// The preview must be running (npm run preview). CHROME sets the browser; the default is Google Chrome on macOS.
// Figures depend on today's date, as in the add-on: retake the images for each release.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const out = resolve(root, 'docs/images');
const URL_ = process.env.PREVIEW_URL ?? 'http://localhost:5174/';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const WIDTH = 1280;
const HEIGHT = 900;
const only = process.argv[2];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- A minimal DevTools Protocol client ---------------------------------------------------------------------------
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = pages.find((p) => p.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

function client(ws) {
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      const { ok, fail } = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? fail(new Error(m.error.message)) : ok(m.result);
    }
  });
  return (method, params = {}) => new Promise((ok, fail) => {
    waiting.set(++id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

// --- Page helpers, run in the page -----------------------------------------------------------------------------------
async function run(send, expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

/** Clicks the visible element whose own text is `text` (buttons, menu items, tabs), or fails. */
const click = (send, text, within = 'document') => run(send, `(() => {
  const all = [...${within}.querySelectorAll('button, [role=menuitem], [role=radio], [role=tab], a')];
  const el = all.find((x) => x.textContent.trim() === ${JSON.stringify(text)} && x.offsetParent !== null);
  if (!el) throw new Error('No element with text ' + ${JSON.stringify(text)});
  el.scrollIntoView({ block: 'center' });
  for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
    el.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, { bubbles: true, button: 0 }));
  return true;
})()`);

/** Opens the "⋮" menu of the table row that contains `rowText`. */
const rowMenu = (send, rowText) => run(send, `(() => {
  const row = [...document.querySelectorAll('tr')].find((r) => r.textContent.includes(${JSON.stringify(rowText)}));
  if (!row) throw new Error('No row with ' + ${JSON.stringify(rowText)});
  const b = row.querySelector('[aria-label="Term actions"]');
  b.scrollIntoView({ block: 'center' });
  for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
    b.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, { bubbles: true, button: 0 }));
  return true;
})()`);

/** Types into an input the way React notices. */
const type = (send, selector, value) => run(send, `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  return true;
})()`);

/** Opens the list item whose toggle starts with `text` (a template's details) and marks it [data-shot] for capture. */
const expand = (send, text) => run(send, `(() => {
  const b = [...document.querySelectorAll('li button[aria-expanded]')].find((x) => x.textContent.trim().startsWith(${JSON.stringify(text)}));
  if (!b) throw new Error('No item starting with ' + ${JSON.stringify(text)});
  if (b.getAttribute('aria-expanded') !== 'true') b.click();
  b.closest('li').setAttribute('data-shot', '');
  return true;
})()`);

/** Types into a cell of the last row of a nested grid (the kit's DataGrid): opens it, types, and presses Enter. */
const cell = (send, col, value) => run(send, `(async () => {
  const rows = document.querySelectorAll('[data-slot=grid-body] [role=row]');
  const w = rows[rows.length - 1]?.querySelector('[aria-colindex="${col}"] [data-slot=grid-cell-wrapper]');
  if (!w) throw new Error('No grid cell in column ${col}');
  for (const t of ['mousedown', 'mouseup', 'click', 'dblclick']) w.dispatchEvent(new MouseEvent(t, { bubbles: true, button: 0, detail: t === 'dblclick' ? 2 : 1 }));
  await new Promise((r) => setTimeout(r, 300));
  const el = w.querySelector('input');
  if (!el) throw new Error('The grid cell did not open for editing');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(String(value))});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  return true;
})()`);

/**
 * The box of an element: a CSS selector, the card whose title starts with `card:<title>`, or the card that holds
 * `in-card:<selector>`. Scrolled into view first.
 */
const box = (send, target) => run(send, `(() => {
  const t = ${JSON.stringify(target)};
  let el;
  if (t.startsWith('card:')) {
    const title = [...document.querySelectorAll('[data-slot=card-title], h3, h2')].find((h) => h.textContent.trim().startsWith(t.slice(5)));
    el = title?.closest('[data-slot=card]') ?? title?.parentElement?.parentElement;
  } else if (t.startsWith('in-card:')) el = document.querySelector(t.slice(8))?.closest('[data-slot=card]');
  else el = document.querySelector(t);
  if (!el) throw new Error('Nothing to capture: ' + t);
  const r = el.getBoundingClientRect();
  return { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: r.width + 24, height: r.height + 24 };
})()`);

// --- The shots ---------------------------------------------------------------------------------------------------------
// Each: a name (the file), steps to get there, and what to capture. Steps start from a freshly loaded page.
const shots = [
  { name: 'terms', steps: [], capture: 'viewport' },
  { name: 'liquidity-classes', steps: [['click', 'Liquidity']], capture: 'in-card:[role=img][aria-label^="Available"]' },
  { name: 'liquidity-ladder', steps: [['click', 'Liquidity']], capture: 'card:When does your money become available?' },
  { name: 'maturity-timeline', steps: [['click', 'Liquidity']], capture: 'card:Deposit maturity timeline' },
  { name: 'coming-in', steps: [['click', 'Liquidity'], ['click', '12m']], capture: 'card:Coming in by month' },
  { name: 'inflation', steps: [['click', 'Liquidity'], ['click', 'Compare with inflation'], ['type', '#st-inflation-USD', '3'], ['click', 'Save']],
    capture: 'in-card:[role=img][aria-label^="Available"]' },
  { name: 'planner', steps: [['click', 'Need money?'], ['type', '#plan-amount', '30000'], ['wait', 800]], capture: '#planner-panel' },
  { name: 'withdraw', steps: [['row', '2027-03-15'], ['click', 'What if I break this term…']], capture: '[role=dialog]' },
  { name: 'top-ups', steps: [['row', 'top-up'], ['click', 'Add money'], ['cell', 4, '5000'], ['wait', 500]], capture: '[data-money]' },
  { name: 'templates', steps: [['click', 'Settings'], ['click', 'Templates'], ['expand', 'Super time deposit, 3 years or more']], capture: '[data-shot]' },
  { name: 'archive', steps: [['click', 'Archive']], capture: 'card:Bank C' }
];

async function main() {
  try {
    await fetch(URL_);
  } catch {
    throw new Error(`The preview is not running at ${URL_}: start it with npm run preview.`);
  }
  mkdirSync(out, { recursive: true });
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, '--hide-scrollbars', '--no-first-run',
    `--user-data-dir=${resolve(root, 'node_modules/.cache/screenshots-chrome')}`, 'about:blank'], { stdio: 'ignore' });
  try {
    const ws = new WebSocket(await connect());
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    const send = client(ws);
    await send('Page.enable');
    const viewport = (height) => send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height, deviceScaleFactor: 2, mobile: false });
    for (const shot of shots.filter((s) => !only || s.name.includes(only))) {
      await viewport(HEIGHT);
      await send('Page.navigate', { url: URL_ });
      await sleep(2500);
      for (const [kind, a, b] of shot.steps) {
        if (kind === 'click') await click(send, a);
        else if (kind === 'row') await rowMenu(send, a);
        else if (kind === 'type') await type(send, a, b);
        else if (kind === 'cell') await cell(send, a, b);
        else if (kind === 'expand') await expand(send, a);
        else if (kind === 'wait') await sleep(a);
        await sleep(700);
      }
      await sleep(600);
      if (shot.capture !== 'viewport') {
        // A viewport as tall as the page: nothing scrolls, so an element's box is where it is on the page, and the
        // sticky page header covers nothing.
        await viewport(await run(send, 'document.documentElement.scrollHeight'));
        await run(send, 'window.scrollTo(0, 0)');
        await sleep(600);
      }
      const clip = shot.capture === 'viewport' ? { x: 0, y: 0, width: WIDTH, height: HEIGHT } : await box(send, shot.capture);
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
      writeFileSync(resolve(out, `${shot.name}.png`), Buffer.from(data, 'base64'));
      console.log(`docs/images/${shot.name}.png`);
    }
    ws.close();
  } finally {
    chrome.kill();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
