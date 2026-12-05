// Validates rule pack files and runs the worked examples in them.
//
//   npm run validate-rules -- path/to/pack.json [more.json …]
//
// For each file: the schema check (every error, with its path), then every example of every rule. Exits with 1 when
// any file is invalid or any example does not come out as written, so it can gate a pull request.
import { readFileSync } from 'node:fs';
import { parsePack, runExamples } from '../src/index.ts';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: npm run validate-rules -- <pack.json> [more.json …]');
  process.exit(2);
}

let failed = false;
for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    console.error(`${file}: cannot be read (${(e as Error).message})`);
    failed = true;
    continue;
  }
  const v = parsePack(text);
  if (!v.ok) {
    failed = true;
    console.error(`${file}: invalid`);
    for (const e of v.errors) console.error(`  ${e}`);
    continue;
  }
  const checks = v.value.rules.flatMap(runExamples);
  const wrong = checks.filter((c) => !c.ok);
  for (const c of wrong) console.error(`  ${c.rule} examples[${c.index}].expect.${c.figure}: expected ${c.expected}, the engine gives ${c.actual}`);
  if (wrong.length) failed = true;
  console.log(`${file}: ${wrong.length ? 'examples fail' : 'valid'} (${v.value.rules.length} rule(s), ${v.value.presets.length} preset(s), ${checks.length - wrong.length}/${checks.length} example figure(s) as written)`);
}
process.exit(failed ? 1 : 0);
