// The rule language's documented examples (docs/dsl/examples) are accepted or refused exactly as the documentation says.
// Valid packs must validate and every worked example in them must come out as written; each invalid pack must fail
// with the errors listed in invalid/expected-errors.json. A documented error ending in " (…)" is matched by its start,
// because the rest is the JavaScript runtime's own JSON parser message.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parsePack, runExamples } from './index.ts';

const dir = new URL('../../../docs/dsl/examples/', import.meta.url);
const json = (d: URL) => readdirSync(d).filter((f) => f.endsWith('.json'));

test('documented valid rule packs validate, and their worked examples come out as written', () => {
  const files = json(dir);
  assert.ok(files.length >= 7);
  for (const f of files) {
    const v = parsePack(readFileSync(new URL(f, dir), 'utf8'));
    assert.ok(v.ok, `${f}: ${v.ok ? '' : v.errors.join('; ')}`);
    const checks = v.value.rules.flatMap(runExamples);
    assert.ok(checks.length > 0, `${f} has worked examples`);
    for (const c of checks) assert.equal(c.actual, c.expected, `${f} ${c.rule} examples[${c.index}].${c.figure}`);
  }
});

test('documented invalid rule packs fail with exactly the documented errors', () => {
  const inv = new URL('invalid/', dir);
  const expected = JSON.parse(readFileSync(new URL('expected-errors.json', inv), 'utf8')) as Record<string, string[]>;
  const files = json(inv).filter((f) => f !== 'expected-errors.json');
  assert.deepEqual(files.sort(), Object.keys(expected).sort(), 'every invalid example has its errors documented');
  for (const f of files) {
    const v = parsePack(readFileSync(new URL(f, inv), 'utf8'));
    assert.equal(v.ok, false, `${f} must be refused`);
    const got = v.ok ? [] : v.errors;
    assert.equal(got.length, expected[f].length, `${f}: ${got.join('; ')}`);
    expected[f].forEach((e, i) => (e.endsWith(' (…)') ? assert.ok(got[i].startsWith(e.slice(0, -4)), `${f}: ${got[i]}`) : assert.equal(got[i], e, f)));
  }
});

test('every complete rule pack shown in the documentation validates, and its examples come out as written', () => {
  const docs = new URL('../../../docs/', import.meta.url);
  const pages = (readdirSync(docs, { recursive: true }) as string[]).filter((f) => f.endsWith('.md'));
  let n = 0;
  for (const page of pages) {
    const text = readFileSync(new URL(page, docs), 'utf8');
    for (const [, block] of text.matchAll(/```json\n([\s\S]*?)```/g)) {
      if (!/^\{\s*"schemaVersion"/.test(block)) continue;
      const v = parsePack(block);
      assert.ok(v.ok, `${page}: ${v.ok ? '' : v.errors.join('; ')}`);
      for (const c of v.value.rules.flatMap(runExamples)) assert.equal(c.actual, c.expected, `${page} ${c.rule} examples[${c.index}].${c.figure}`);
      n++;
    }
  }
  assert.ok(n >= 1, 'the specification shows at least one complete pack');
});
