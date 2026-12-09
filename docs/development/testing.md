# Testing

This page describes the automated checks, what each covers, and how to add tests. Every check runs with
`npm run check` from the repository root.

## The checks

| Check | Command | Covers |
|---|---|---|
| Type-check | `npm run type-check` | Strict TypeScript in every package, with unused locals reported. |
| Engine tests | `npm test -w @fructus/engine` | Every calculation, the rule language, the built-in packs and their examples, the documentation's rule examples, posting and the host contract. |
| Add-on tests | `npm test -w wealthfolio-fructus-addon` | Mapping terms to the engine, matching, renewal, coverage, insurance, stored data and upgrades (including data each released version wrote, in `src/lib/fixtures/`), rule snapshots, templates, packs, CSV, the host adapter and its permissions; then the host-stylesheet check. |
| Playground build | `npm run build -w @fructus/playground` | The playground compiles against the engine. |
| Documentation links | `npm run check:docs` | Every relative link and anchor in every Markdown file. |

Tests use Node's built-in test runner (`node --test`) on the TypeScript sources directly. There is no separate
test framework, no browser test and no network access. Tests fix every date explicitly; none depends on the current
date.

## Kinds of test

- **Golden figures.** Results that must never change, such as "100,000,000 VND at 5.5 % earns 2,817,808 by day 187"
  (`packages/engine/src/interest.test.ts`). They were fixed in add-on version 0.2 and guarded the move to decimal
  arithmetic.
- **Boundary and edge cases.** Leap years, month ends, the start and maturity dates, zero rate, zero principal, a
  100 % tax, every rounding mode, every compounding frequency, every early-withdrawal kind.
- **Invariants**, named `invariant: …`: a calculation never changes its inputs; a term keeps its rule version;
  editing a template never changes existing terms; the same payment is never posted twice; the add-on has no code that
  updates or deletes an activity.
- **Executable examples.** Every `examples[]` entry in the built-in packs and in `docs/dsl/examples/` is calculated and
  compared with its stated figures; every invalid documentation example must fail with its documented errors; every
  complete rule pack shown in a documentation page must validate.

## Host-stylesheet check

`packages/wealthfolio/dev/check-classes.mjs` extracts every Tailwind class used in `src/` and checks that
Wealthfolio's stylesheet (`dev/styles/host.css`) defines it. Inside Wealthfolio an add-on receives only that
stylesheet, so a missing class would silently have no effect. The check needs `dev/styles/host.css`, which exists
only after `bash dev/fetch-styles.sh <saved main-*.css>` (see [setup](setup.md#run-the-add-on-without-wealthfolio));
without it the check is skipped with a note.

## Adding a test

- Put a test next to the module it covers, in `<module>.test.ts`.
- Import from the module or the package's `index.ts`; use fixed dates.
- State expected figures as strings (`'2817808'`) and derive them by hand in a comment or in the test's name, so that
  the test checks the engine against an independent calculation rather than against itself.
- For a financial change, see [what a calculation change must include](../../CONTRIBUTING.md#changing-a-financial-calculation).

## Verifying diagrams

Diagrams are Mermaid code blocks. They are not checked automatically. After changing one, render it with any Mermaid
renderer (for example the Mermaid Live Editor, or a static-site generator with Mermaid support) and check that state
and class names still match the source code.
