# Other host applications

This page describes the engine's host-adapter contract, which exists today, and the research on adapters for other
applications, which do **not** exist. Only the Wealthfolio adapter is implemented.

## The host-adapter contract (implemented)

`packages/engine/src/host.ts` defines how any application ("host") can use the engine to record interest. The
Wealthfolio add-on implements it in `packages/wealthfolio/src/lib/host.ts`.

A host adapter declares its capabilities and provides three methods:

| Member | Purpose |
|---|---|
| `capabilities` | `readAccounts`, `readTransactions`, `createInterestTransactions`, `storeData`, `transactionReferences`, `clientTransactionIds`, each true or false. |
| `getAccounts()` | The host's accounts: identifier, name, currency. |
| `getInterestTransactions(accountIds)` | The host's interest transactions on those accounts, with the event key when the host kept the reference. |
| `createInterestTransaction(input)` | Creates one interest transaction and returns its identifier. |

The contract has no method to update or delete a transaction, move money, or set a balance, so no caller can request
one. `postInterest` posts one payable interest event at most once: it refuses an event that is not due or is already
in the posting log, adopts a transaction that the host already has for the event, and otherwise creates one.

Every adapter MUST:

- create interest transactions only, only for a due payment, at most once;
- never update or delete a host transaction, move principal or set a balance, even where the host's API allows it;
- keep a reference from the host transaction to the event key where the host allows it;
- declare its capabilities accurately. The engine's calculations need no capability at all.

## Research on other hosts (not implemented)

The project investigated two other applications from their public documentation. These notes may be out of date;
each claim must be checked against a running instance before an adapter is written.

### Actual Budget

- Integrations are external Node.js scripts using `@actual-app/api`; there are no in-app pages.
- `importTransactions` does not add a transaction twice when it has the same `imported_id`, which fits the posting
  model: the event key can be the `imported_id`.
- Amounts are integers (the amount × 100), and accounts carry no currency: a budget is single-currency.
- To check: the sign convention of an inflow, the current `downloadBudget` signature, and whether budget rules run by
  `importTransactions` can change an imported transaction.

### Ghostfolio

- Integrations are external clients of its HTTP API; `POST /api/v1/import` accepts activities of type `INTEREST`.
- Its duplicate detection is not documented, it has no caller-supplied identifiers, and a reference could only be
  kept in the comment. An adapter would rely on its own posting log.
- To check: how an INTEREST activity is entered (symbol, data source, quantity and unit price), the duplicate rule
  (two equal payments on the same day from two deposits must not be taken for duplicates), and whether the export
  carries identifiers and comments.

Neither adapter is scheduled. If one is built, it would be a command-line tool that reads deposits from a local file,
because neither application can host the add-on's pages or storage.
