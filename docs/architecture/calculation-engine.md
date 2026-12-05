# Calculation engine

This page describes the code of `@fructus/engine` (`packages/engine`): its modules, its public functions, its error
handling and its design constraints. The [specification](../dsl/specification.md#5-calculation-semantics) defines what
each calculation computes; this page describes how the code is arranged to compute it.

## Design constraints

The engine MUST remain:

- **pure**: no clock (every function that depends on a date takes it as an argument), no storage, no network, no
  global mutable state; a calculation never modifies its arguments;
- **host-independent**: no import of React, Wealthfolio or any user-interface code;
- **deterministic**: the same arguments always give the same result, on every device and time zone;
- **exact**: amounts and rates are `Decimal` values (34 significant digits); rounding happens only where a rule says.

The package depends only on `decimal.js`. Its entry point, `src/index.ts`, re-exports every module, and the package is
consumed as TypeScript source by the add-on and the playground.

## Modules

| Module | Responsibility | Main exports |
|---|---|---|
| `decimal.ts` | Exact decimals and explicit rounding | `Decimal`, `dec`, `sum`, `roundTo`, `ROUNDING_MODES`, `amountText` |
| `money.ts` | An amount in one currency; no cross-currency arithmetic without a rate | `money`, `addMoney`, `totalsByCurrency`, `convert`, `CurrencyMismatchError` |
| `dates.ts` | Calendar dates in UTC | `isDate`, `daysBetween`, `addDays`, `addMonths`, `today`, `dayOf` |
| `daycount.ts` | Day-count conventions | `yearFraction`, `DAY_COUNTS` |
| `rules.ts` | The internal rule model used by calculations | `Rules`, `EarlyRule`, `Access`, `Penalty`, `mergeRules`, `accessOf`, `roundingOf` |
| `interest.ts` | Payment schedule, expected and accrued interest, early-withdrawal interest, APY | `calculate`, `schedule`, `interestBetween`, `earlyWithdrawalNet`, `apy`, `maturityOf`, `monthsHeld`, `checkDeposit`, `DepositError` |
| `rule-schema.ts` | The rule language: types, validation, parsing, conversion, snapshots | `validatePack`, `validateRule`, `validatePreset`, `parsePack`, `rulesOfDefinition`, `definitionOfRules`, `snapshotOf`, `RULE_SCHEMA_VERSION` |
| `builtins.ts` | The built-in rule packs, validated at load | `BUILT_IN_PACKS`, `BUILT_IN_RULES`, `BUILT_IN_PRESETS`, `findRule` |
| `examples.ts` | Running a rule's worked examples | `runExamples`, `exampleDeposit` |
| `withdrawal.ts` | Early-withdrawal simulation and charges | `simulateWithdrawal`, `penaltiesFor`, `cheapestFirst` |
| `liquidity.ts` | Liquidity classes, ladder, notes, interest summary, real yield | `classify`, `cashItem`, `overview`, `ladder`, `notes`, `interestSummary`, `realYield` |
| `planner.ts` | Emergency withdrawal planner | `planWithdrawal` |
| `hash.ts` | SHA-256 and name-based UUIDs, for deterministic identifiers | `sha256`, `uuidFromName` |
| `posting.ts` | Interest events and the guards on posting them | `interestEvents`, `canPost`, `postingKey`, `transactionIdOf`, `recordOf` |
| `host.ts` | The host-adapter contract and idempotent posting | `FinancialHostAdapter`, `HostCapabilities`, `postInterest`, `PostingError` |

Most modules have a test file of the same name (`*.test.ts`). The exceptions are covered elsewhere: `dates.ts` by
`daycount.test.ts`; `hash.ts` and `host.ts` by `posting.test.ts`; `builtins.ts` and `examples.ts` by
`builtins.test.ts` and `docs-examples.test.ts`; `rules.ts` holds types and small helpers used by every calculation
test.

## The main entry point

```ts
import { calculate, findRule, rulesOfDefinition } from '@fructus/engine';

const rules = rulesOfDefinition(findRule('vn-maturity', 1)!);
const result = calculate(
  { id: 'd1', principal: '100000000', ratePct: '5.5', start: '2026-06-01', months: 12, currency: 'VND' },
  rules,
  '2026-12-05'
);
result.accrued.gross.toString();   // "2817808"
result.expected.net.toString();    // "5500000"
result.maturity;                   // "2027-06-01"
result.assumptions;                // the conventions used, in words
```

`calculate` returns a `CalculationResult`: the deposit's identity, rate and APY, dates, state, expected and accrued
interest (each gross, tax and net), the early-withdrawal figure, the maturity value, every payment with its exact and
rounded interest, and the assumptions in words. Amounts are `Decimal` values.

## Errors

| Error | Thrown by | When |
|---|---|---|
| `DepositError` | `calculate`, `schedule` | The deposit is invalid: start not a date, months not a whole number from 1 to 600, principal not above 0, rate below 0 or not a number, or the as-of date not a date. The message lists every problem. |
| `RangeError` | Rounding, day count, compounding, money | A value outside the internal model, such as an unknown day count passed without validation. Validated rules cannot cause it. |
| `CurrencyMismatchError` | `addMoney` | Two amounts in different currencies. |
| `PostingError` | `postInterest` | Posting refused: not payable yet, already posted, not interest, no currency, or the host cannot take interest transactions. `reason` holds the code. |

Validation of rule packs does not throw: it returns `{ ok: false, errors }` (see [validation](../dsl/validation.md)).
An invalid **built-in** pack throws when the engine is loaded, because it is a defect of the release.

## Changing a calculation

A change to any calculation is a change to the specification. The [contributing guide](../../CONTRIBUTING.md#changing-a-financial-calculation)
lists what such a change must include.
