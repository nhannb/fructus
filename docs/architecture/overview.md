# Architecture overview

This page describes how the Fructus code is organised and how data flows through it. It documents the code as it
exists; planned work is labelled as such. [Project structure](../development/project-structure.md) lists the files.

## Components

Fructus is an npm workspace with three packages:

| Package | Path | Role | Depends on |
|---|---|---|---|
| `@fructus/engine` | `packages/engine` | The interest engine and the rule language: pure TypeScript functions with no user interface, storage, network or host application. | `decimal.js` |
| `wealthfolio-fructus-addon` | `packages/wealthfolio` | The Wealthfolio add-on "Fructus Cash & Deposits": React user interface, persistence in add-on storage, and the Wealthfolio host adapter. | `@fructus/engine`, Wealthfolio's add-on SDK and UI kit (provided by Wealthfolio at run time) |
| `@fructus/playground` | `apps/playground` | A static web page for trying rules and deposits against the engine. A development tool; not shipped to users. | `@fructus/engine` |

```mermaid
flowchart LR
  subgraph WF[Wealthfolio]
    API[Add-on API: accounts, portfolio, activities, settings, files, storage]
    DB[(Wealthfolio database)]
    API --- DB
  end
  subgraph Addon[wealthfolio-fructus-addon]
    UI[React pages and dialogs]
    Lib[lib: terms, settings, matching, templates, packs, CSV]
    Host[host.ts: Wealthfolio adapter]
    UI --> Lib
    UI --> Host
    Lib --> Host
  end
  subgraph Engine["@fructus/engine"]
    Calc[interest, withdrawal, liquidity, planner]
    Rules[rule language: schema, built-in packs, examples]
    Post[posting guards and host contract]
  end
  Lib --> Calc
  Lib --> Rules
  Host --> Post
  Host --> API
  PG[playground] --> Calc
  PG --> Rules
```

The dependency direction is fixed: the add-on imports the engine; the engine imports nothing from the add-on or from
Wealthfolio. The engine is bundled into the add-on's single JavaScript file at build time.

## Boundaries

| Boundary | Rule | How it is enforced |
|---|---|---|
| Engine has no side effects | Engine functions read their arguments and return values. They have no clock (the caller passes the date), no storage and no network access. | Tests freeze inputs and check that a calculation changes nothing. The engine package has no dependency that could perform input or output. |
| Calculation is independent of the user interface | All financial figures come from the engine. The add-on's `lib/engine.ts` only maps stored terms to engine inputs and converts rounded results to numbers for display. | Code review; the playground uses the same engine functions and shows the same figures. |
| One write path to Wealthfolio | The add-on can create an INTEREST activity, and nothing else, through `host.ts`. | A test reads the manifest and checks its permissions; another scans the add-on's source for any other activity, account or update call. |
| Rules are data | The rule language has no code, formulas or references to external resources. | The validator refuses unknown fields; see [validation](../dsl/validation.md). |

## Data flow of one page view

1. `useDeposits` (`hooks/useDeposits.ts`) loads, through the Wealthfolio API: the cash accounts, their latest
   valuations, the INTEREST activities on them, the add-on's stored terms, settings and posting log, and the base
   currency.
2. `load` (`lib/settings.ts`) validates and, when needed, upgrades the stored data (see
   [persistence](persistence.md#upgrades)).
3. `resolved` attaches to each term the rules it follows: its snapshot, its Custom rules, or its template's rules.
4. The engine calculates each term's schedule and figures as of today's date.
5. `matchPayments` and `withPostings` (`lib/matching.ts`) match INTEREST activities and posted payments to expected
   payments, which gives each term's status.
6. The components render the figures. Nothing is stored unless the user saves.

## Further reading

- [Calculation engine](calculation-engine.md): the engine's modules and public interface.
- [Persistence](persistence.md): what is stored, where, and how it is upgraded.
- [Wealthfolio integration](wealthfolio-integration.md): the add-on API that Fructus uses.
- [Other host applications](future-hosts.md): the host-adapter contract and planned adapters.
