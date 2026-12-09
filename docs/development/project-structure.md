# Project structure

This page lists the repository's directories and the files a contributor most often changes.
[Architecture overview](../architecture/overview.md) explains how the parts fit together.

```text
.
├── README.md, CONTRIBUTING.md, CHANGELOG.md, LICENSE
├── package.json              npm workspaces and the root scripts
├── scripts/check-docs.mjs    documentation link check
├── docs/                     the documentation (this site)
│   └── dsl/examples/         rule packs checked by the test suite
├── packages/
│   ├── engine/               @fructus/engine
│   │   ├── src/              one module per concern, each with *.test.ts
│   │   ├── rules/            built-in rule packs (one file per country, by convention only), plus generic.json
│   │   └── scripts/          validate-rules.ts
│   └── wealthfolio/          wealthfolio-fructus-addon, the add-on
│       ├── manifest.json     Wealthfolio manifest: id, permissions, sidebar link
│       ├── src/
│       │   ├── addon.tsx     entry point: registers the route
│       │   ├── pages/        DepositsPage.tsx: the page and its two views
│       │   ├── components/   dialogs, tables, cards, liquidity sections
│       │   ├── hooks/        useDeposits.ts: loading and saving through the Wealthfolio API
│       │   └── lib/          everything that is not presentation, each with *.test.ts
│       └── dev/              preview page, simulated host, stylesheet tools
└── apps/
    └── playground/           the rule playground (Vite, no framework)
```

## The add-on's `lib/` modules

| Module | Responsibility |
|---|---|
| `engine.ts` | The stored `Term`; mapping a term to the engine; figures as numbers; `total` and `plus` for exact sums; the term form's validation (`parseTerm`). |
| `matching.ts` | Matching INTEREST activities to payments; term status; missed payouts. |
| `renewal.ts` | Renewing a due term. |
| `coverage.ts` | Terms on an account against its balance. |
| `insurance.ts` | Deposit-insurance exposure per bank. |
| `settings.ts` | Stored settings and terms: defaults, reading, upgrades, rule snapshots, template list, custom field checks. |
| `templates.ts` | Built-in templates from the newest version of each engine rule; template selection; `sameRules`, `refOf`. |
| `packs.ts` | Export and import of rule packs. |
| `compare.ts` | A term's figures under two sets of rules, for updating a term to a newer rule version. |
| `host.ts` | The Wealthfolio host adapter and the posting log. |
| `calendar.ts` | Payments by month, and overdue payments. |
| `csv.ts` | CSV export. |
| `describe.ts` | Rules in words. |

## Where to make a change

| Change | Files |
|---|---|
| A calculation | `packages/engine/src/*.ts`, its test, `docs/dsl/specification.md` |
| A rule-language field | `packages/engine/src/rule-schema.ts`, `rules.ts`, the calculation, tests, `docs/dsl/vocabulary.md`, an example in `docs/dsl/examples/` |
| A built-in country rule | `packages/engine/rules/<country>.json` (new file: also `src/builtins.ts`) |
| Stored data | `packages/wealthfolio/src/lib/settings.ts` and its test, `docs/architecture/persistence.md` |
| A Wealthfolio API call | `packages/wealthfolio/src/lib/host.ts` or `hooks/useDeposits.ts`, `manifest.json` permissions, `docs/architecture/wealthfolio-integration.md` |
| User interface | `packages/wealthfolio/src/components/`, `pages/`, the user guide |
