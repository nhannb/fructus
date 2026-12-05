// Fails when src/ uses a Tailwind class that Wealthfolio's own stylesheet doesn't define: inside Wealthfolio an add-on
// gets only the host's compiled CSS, so such a class silently does nothing. Run by `npm test`.
//
// Needs dev/styles/host.css, the host's real stylesheet: `bash dev/fetch-styles.sh <a running Wealthfolio's
// /assets/main-*.css>`. Without it the check is skipped (with a note), so a fresh clone still tests.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const hostCss = join(root, 'dev/styles/host.css');
if (!existsSync(hostCss)) {
  console.log('check-classes: skipped (no dev/styles/host.css; see dev/fetch-styles.sh)');
  process.exit(0);
}
const css = readFileSync(hostCss, 'utf8');
const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));

/** The text of className={…}, matching braces (template literals with ${…} nest them). */
function braced(src, at) {
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(at + 1, i);
  }
  return '';
}

/** Every string a className expression can produce: quoted strings and the fixed parts of template literals. */
function strings(expr) {
  const out = [];
  for (const m of expr.matchAll(/'([^'\\]*)'|"([^"\\]*)"|`((?:[^`\\]|\\.)*)`/g)) {
    // A string compared against (x === 'number') is a value, not a class.
    if (/[=!]==?\s*$/.test(expr.slice(0, m.index)) || /^\s*[=!]==?/.test(expr.slice(m.index + m[0].length))) continue;
    if (m[3] !== undefined) out.push(...m[3].split(/\$\{[^}]*\}/), ...strings(m[3].match(/\$\{([^}]*)\}/g)?.join(' ') ?? ''));
    else out.push(m[1] ?? m[2]);
  }
  return out;
}

const used = new Map();
const CLASS = /^!?-?[a-z][\w:/.[\]%-]*$/;
for (const f of files(join(root, 'src')).filter((f) => f.endsWith('.tsx'))) {
  const src = readFileSync(f, 'utf8');
  const lists = [];
  for (const m of src.matchAll(/className=("([^"]*)"|\{)/g)) lists.push(...(m[2] !== undefined ? [m[2]] : strings(braced(src, m.index + 'className='.length))));
  // className={NAME}: the string the file's `const NAME = '...'` holds.
  for (const [, name] of src.matchAll(/className=\{([A-Za-z_]\w*)\}/g)) {
    const m = src.match(new RegExp(`const ${name}\\s*=\\s*['"\`]([^'"\`]+)['"\`]`));
    if (m) lists.push(m[1]);
  }
  for (const l of lists) for (const c of l.split(/\s+/)) if (CLASS.test(c)) used.set(c, [...(used.get(c) ?? []), f.slice(root.length)]);
}
// Our own stylesheet's classes (src/addon.css, prefixed fx-) are defined by the add-on itself.
const own = existsSync(join(root, 'src/addon.css')) ? new Set([...readFileSync(join(root, 'src/addon.css'), 'utf8').matchAll(/\.(fx-[\w-]+)/g)].map((m) => m[1])) : new Set();
// CSS escapes every character but letters, digits, - and _ in a class selector.
const esc = (c) => c.replace(/[^A-Za-z0-9_-]/g, (x) => `\\${x}`).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const missing = [...used.keys()].filter((c) => !own.has(c) && !new RegExp(`\\.${esc(c)}(?=[\\s{:,.>)\\[])`).test(css)).sort();
console.log(`check-classes: ${used.size} classes, ${missing.length} not in the host stylesheet`);
for (const c of missing) console.log(`  ${c}  (${[...new Set(used.get(c))].join(', ')})`);
process.exit(missing.length ? 1 : 0);
