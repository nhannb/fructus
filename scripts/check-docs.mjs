// Checks the documentation's internal links: every relative link in every Markdown file must point to a file that
// exists, and every #anchor to a heading in that file. External links (http, https, mailto) are not fetched.
//
//   npm run check:docs
//
// Anchors follow the common static-site and GitHub convention: the heading text in lowercase, with punctuation other
// than hyphens and underscores removed and each space replaced by a hyphen.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const skip = new Set(['node_modules', '.git', 'dist', '.claude']);

function markdownFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...markdownFiles(p));
    else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

/** The text of a file with fenced code blocks and inline code removed, so links shown as code are not checked. */
const prose = (text) => text.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, '');

export const slug = (heading) =>
  heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

function anchors(file) {
  const text = readFileSync(file, 'utf8').replace(/^```[\s\S]*?^```/gm, '');
  return new Set([...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1].replace(/`/g, ''))));
}

const problems = [];
let links = 0;
for (const file of markdownFiles(root)) {
  const text = prose(readFileSync(file, 'utf8'));
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:)/.test(target)) continue;
    links++;
    const [path, anchor] = target.split('#');
    const dest = path ? resolve(dirname(file), decodeURIComponent(path)) : file;
    const where = relative(root, file);
    if (!existsSync(dest)) {
      problems.push(`${where}: ${target}: no such file`);
      continue;
    }
    if (anchor && statSync(dest).isFile() && dest.endsWith('.md') && !anchors(dest).has(anchor))
      problems.push(`${where}: ${target}: no heading #${anchor} in ${relative(root, dest)}`);
  }
}

for (const p of problems) console.error(p);
console.log(`check-docs: ${links} internal links, ${problems.length} broken`);
process.exit(problems.length ? 1 : 0);
