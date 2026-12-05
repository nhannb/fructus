# Wealthfolio integration

This page describes how the add-on plugs into Wealthfolio: the manifest, the entry point, the API functions it calls,
and what it does with each. The API names are those of `@wealthfolio/addon-sdk` 3.13.1, the version the add-on is
built against.

## Concepts that belong to Wealthfolio

Fructus uses Wealthfolio's concepts with Wealthfolio's names and adds none in their place:

| Wealthfolio concept | SDK name | Use in Fructus |
|---|---|---|
| Account of type Cash | `Account` with `accountType: 'CASH'` | The container of terms. Archived accounts (`isArchived`) are excluded. |
| Account valuation | `portfolio.getLatestValuations` → `totalValue` | The account's balance, for coverage and cash outside terms. |
| Interest activity | `ActivityType` `INTEREST` | Received interest; the only kind of record the add-on creates. |
| Base currency | `settings.get()` → `baseCurrency` | A hint for the first visit's template list. |
| Add-on storage | `storage.get`, `storage.set` | The add-on's own data. |

Concepts that belong to Fructus and have no Wealthfolio equivalent: the term (deposit contract), the interest rule,
the template, the rule snapshot, the posting log, and every calculated figure.

## Manifest

`packages/wealthfolio/manifest.json` declares:

| Field | Value | Note |
|---|---|---|
| `id` | `term-deposits` | MUST NOT change: Wealthfolio keys the add-on's storage by it. |
| `name` | `Fructus Cash & Deposits` | The display name. |
| `sdkVersion`, `minWealthfolioVersion` | `3.13.1`, `3.13.0` | |
| `contributes.routes` | `term-deposits` | The route id MUST equal the id registered in `src/addon.tsx`. |
| `contributes.links.sidebar` | "Deposits", icon `piggy-bank` | |
| `hostDependencies` | React, React DOM, TanStack Query, Wealthfolio SDK and UI kit, date-fns, lucide-react, Recharts | Provided by Wealthfolio at run time and not bundled. |
| `permissions` | See [installation](../getting-started/installation.md#permissions) | Each with its purpose. |

## Entry point

`src/addon.tsx` exports Wealthfolio's enable function. On enable it registers the route `/addons/term-deposits` with a
component that wraps `DepositsPage` in Wealthfolio's TanStack Query client (`api.query.getClient()`). The host mounts
the route component without passing the add-on context, so the context is kept in a module variable and cleared on
disable.

## API calls

| Call | Where | When |
|---|---|---|
| `accounts.getAll()` | `lib/host.ts` | Each page load; filtered to `CASH`, not archived. |
| `portfolio.getLatestValuations(accountIds)` | `hooks/useDeposits.ts` | Each page load. |
| `activities.search(page, 500, { accountIds, activityTypes: ['INTEREST'] }, '', { id: 'date', desc: true })` | `lib/host.ts` | Each page load, and before recording a payment; paged until all rows are read. |
| `activities.create({...})` | `lib/host.ts` | Only on **Record**; see the [transaction model](../concepts/transaction-model.md#recording-interest-posting). |
| `settings.get()` | `hooks/useDeposits.ts` | Each page load; only `baseCurrency` is read. Failure is ignored. |
| `storage.get` / `storage.set` | `hooks/useDeposits.ts` | Load and save of `terms`, `settings`, `postings`. |
| `files.openSaveDialog(content, name)` | `hooks/useDeposits.ts` | CSV and rule-pack export. |
| `toast.success` / `toast.error` | `hooks/useDeposits.ts` | Results of saving and recording. |

No other API is used. In particular the add-on never calls `activities.update`, `activities.delete`, any account
mutation, or the secrets API.

## The host adapter

`wealthfolioHost(api)` in `lib/host.ts` implements the engine's `FinancialHostAdapter` contract (see
[other host applications](future-hosts.md)) for Wealthfolio:

| Capability | Wealthfolio |
|---|---|
| Read accounts | Yes: cash accounts, not archived |
| Read transactions | Yes: INTEREST activities |
| Create interest transactions | Yes: `activities.create` with `activityType: 'INTEREST'`, the gross amount, the tax as `tax` |
| Store data | Yes: add-on storage |
| Transaction references | Yes: `metadata.fructus` on the activity |
| Caller-supplied transaction identifiers | Yes: `ActivityCreate.id`. Whether every Wealthfolio version honours it has not been verified; the posting log and the metadata reference guard independently. |

## User interface

The add-on uses Wealthfolio's UI kit (`@wealthfolio/ui`) and its chart components, and Tailwind utility classes that
Wealthfolio's own stylesheet contains. Inside Wealthfolio an add-on receives only the host's prebuilt stylesheet, so a
class that Wealthfolio does not itself use has no effect; `dev/check-classes.mjs` fails the tests when the source uses
such a class (see [testing](../development/testing.md#host-stylesheet-check)).

## What happens when Wealthfolio data changes

See the [transaction model](../concepts/transaction-model.md#editing-or-removing-wealthfolio-records).
