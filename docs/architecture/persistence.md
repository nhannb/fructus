# Persistence

This page describes what Fructus stores, where, in which format, and how stored data is upgraded between versions.
The [domain model](../concepts/domain-model.md#ownership) states which data is owned by Wealthfolio and which by the
add-on.

## Where data is stored

The add-on stores its data only in Wealthfolio's **add-on storage**: a key-value store that Wealthfolio keeps in its
own database for each add-on, survives add-on updates, is deleted when the add-on is uninstalled, and, according to the
Wealthfolio SDK, is replicated across a user's paired devices. Each value is a string of at most about 250 KB.
Browser `localStorage` is not used.

| Key | Content | Written when |
|---|---|---|
| `terms` | JSON array of all terms | A term is added, edited, renewed, updated to a newer rule version, closed or deleted; once after an upgrade |
| `settings` | JSON object of the settings, own templates and custom field definitions | Settings are saved; once after an upgrade |
| `postings` | JSON array of posting records | Interest is recorded with **Record** |

Nothing else is persisted. Every calculated figure is derived again on each view.

### Size limit

Before writing `terms` or `postings`, the add-on refuses a value longer than 240,000 characters with the message "too
many terms for one storage value; delete old ones or export them to CSV first", rather than letting Wealthfolio reject
it. A term with a rule snapshot takes roughly 0.5 to 1 KB, so the limit allows several hundred terms.

## Source of truth

| Data | Source of truth |
|---|---|
| Account names, currencies, balances | Wealthfolio |
| Interest received | INTEREST activities in Wealthfolio |
| Which payments the add-on posted | The posting log, together with each activity's `metadata.fructus.key`; when they disagree, the activity in Wealthfolio is authoritative and is adopted |
| Deposit contracts and their rules | The `terms` value |
| Own templates, custom field definitions, preferences | The `settings` value |
| Built-in rules | The engine's `rules/*.json`, shipped inside `addon.js` |

## Stored formats

The TypeScript types are the authoritative definition: `Term` in `packages/wealthfolio/src/lib/engine.ts`, `Settings`
and `FieldDef` in `src/lib/settings.ts`, `Template` in `src/lib/templates.ts`, `PostingRecord` in
`packages/engine/src/posting.ts`.

### Term

```json
{
  "id": "k3m9x2",
  "accountId": "c7a1…",
  "amount": 100000000,
  "rate": 5.5,
  "start": "2026-06-01",
  "months": 12,
  "templateId": "vn-maturity",
  "fields": { "bank": "Bank A" },
  "children": [{ "id": "u7q2", "amount": 20000000, "start": "2026-12-01" }],
  "history": [{ "start": "2025-06-01", "months": 12, "amount": 95000000, "rate": 5.2, "paid": 4940000 }],
  "snapshot": { "ruleId": "vn-maturity", "ruleVersion": 1, "rules": { "compounding": "simple", "dayCount": "act365", "payout": "maturity", "taxPct": 0, "early": { "kind": "demand", "rate": 0.1 } } }
}
```

| Field | Meaning |
|---|---|
| `id` | The term's identifier, unique within the add-on. It is part of every posting key. |
| `accountId` | The Wealthfolio cash account. The term's currency is that account's currency. |
| `amount`, `rate` | Principal and nominal rate, stored as JSON numbers. |
| `start`, `months` | Start date and term length; the maturity date is derived. |
| `templateId` | A template identifier, or `custom`. |
| `rules` | Present only for `custom`: the term's own complete rules. |
| `fields` | Custom field values by field identifier, as strings. |
| `children` | Present when money was added during the current period (0.7 on): its child terms (top-ups). Each child stores only what makes it a child and what it overrides: `id`, `amount`, `start` (after the term's start, before its maturity) and, when it has its own, `rate` and `fields`. Everything else (account, template, rules, maturity, payment dates) is the parent's, inherited when the child is read, so a child cannot disagree with its parent. `amount` is the original amount without them. On load, a child that cannot be calculated is dropped, and a `topUps` list written by a 0.7 test build is read as `children`. An add-on before 0.7 ignores the field and drops it the next time it saves the term. |
| `history` | Ended periods, one per renewal: start, months, amount, rate, and the interest paid when one was matched (`null` otherwise). Periods renewed from 0.6 on also keep `rolloverBasis` (`actual`, `estimated` or `none`: what was added to the next principal), `rolledOverInterest`, the `rules` the period used and, for a template, its `rule` (`id`, `version`). From 0.7 on, a period's `children`; its `amount` is then the original amount, without them. |
| `closedAt`, `closedInterest`, `closedInterestBasis` | Present when the term was closed: the day, the final interest and whether it was the matched payment (`actual`) or the projection (`estimated`). A closed term is shown in **Archive** and left out of every active figure, but its payments are still matched, so the bank's INTEREST for it is never taken for another term. |
| `snapshot` | The rules the term follows (see [compatibility](../dsl/compatibility.md#how-existing-deposits-keep-their-rules)). Absent for `custom`. |

**Precision of stored amounts.** `amount` and `rate` are stored as JSON numbers. A JSON number holds any decimal with
up to 15 significant digits exactly, which covers every principal a user can type (for example 999,999,999,999.99).
The engine converts them to exact decimals before calculating, and the add-on adds stored amounts with decimal
arithmetic (`total` and `plus` in `lib/engine.ts`).

### Settings

| Field | Meaning |
|---|---|
| `version` | Always `2`: the settings format. |
| `defaultTemplate` | The template preselected for new terms. |
| `selection` | `{ templates }`: the ids of the built-in templates the list shows; empty means all. Generic built-ins are always shown. |
| `ownTemplates` | The user's templates, each with its rules and, when edited, its `version`. |
| `fields` | Custom field definitions: `id`, `label`, `type` (`text`, `number`, `date`, `choice`), `options`, `column`. |
| `insuranceField` | The field the deposit-insurance check groups by; empty for no check. |
| `lateAfterDays` | Days before an unmatched payment counts as late. |
| `recordInterest` | Whether **Record interest** is offered. |
| `inflation` | Optional: inflation in % a year by currency code. |
| `cashReserves` | Optional: an amount per Wealthfolio cash account that the planner leaves untouched. |
| `insuranceLimits` | Optional: the user's deposit-insurance limits per bank by currency code, over the add-on's defaults (`DEFAULT_INSURANCE` in `insurance.ts`). |
| `advanced`, `onboarded`, `calendarMonths` | Unused: left from earlier interface options (an advanced switch, a first-visit card, a calendar view). Kept so stored settings read the same. |

### Posting record

```json
{ "key": "k3m9x2:2027-06-01", "depositId": "k3m9x2", "periodFrom": "2026-06-01", "date": "2027-06-01",
  "gross": "5500000", "tax": "0", "net": "5500000", "currency": "VND", "rule": { "id": "vn-maturity", "version": 1 },
  "hostTransactionId": "8f1c…", "postedAt": "2027-06-02T09:14:00.000Z" }
```

Amounts in a posting record are decimal strings. `adopted: true` marks an activity that was found already in
Wealthfolio rather than created.

## Reading stored data

`load` in `src/lib/settings.ts` reads `settings` and `terms` defensively:

- unreadable JSON is treated as absent;
- a term without an identifier, an account, a calendar start date, an amount above 0, a rate of 0 or more, or a whole
  number of months is dropped;
- unknown or invalid settings fall back to their defaults;
- inflation entries outside −50 to 100, or not keyed by a three-letter code, are dropped;
- an unreadable posting log is treated as empty (it is a guard against double posting, not the record of truth).

## Upgrades

`load` upgrades older data and reports `upgraded: true`; `useDeposits` then saves `settings` and `terms` back once.
Every upgrade preserves each term's figures.

| From | Change |
|---|---|
| Add-on 0.1 settings (a country `preset` with rule overrides) | Becomes settings version 2. When the old preset's rules equal a built-in template's rules, that template becomes the default; otherwise the old rules become an own template "… (your 0.1 rules)", so no figure changes. |
| Add-on 0.1 terms (`bank`, `note`, `rules` on the term) | `bank` and `note` become custom fields; a term with rule overrides becomes `custom` with the old effective rules. |
| Terms on a built-in template without a snapshot | Receive a snapshot of the template's current rule version. |
| Terms on an own template without a snapshot (before own-template snapshots existed) | Receive a snapshot of the own template's current rules, version 1. From then on, editing the template no longer changes them. |
| An own template's `insured` limit (add-on 0.5 and earlier) | Moves to `insuranceLimits` under the template's currency, unless the settings already have a figure for it; two templates in one currency give the smaller. The template keeps no limit. |
| A `selection` of whole countries (`{ countries, templates }`, written by test builds when templates had a country) | Becomes the list of those countries' template ids, plus the templates already listed. A fixed table in `settings.ts` maps each former country code to its templates; it is used for nothing else. |

## Dates and time zones

Dates are stored as `YYYY-MM-DD` strings and calculated in UTC (see the
[specification](../dsl/specification.md#51-dates-boundaries-and-elapsed-days)). "Today" is computed in the device's
time zone (`today()` in `packages/engine/src/dates.ts`). Wealthfolio returns an activity's date as an instant; the
add-on converts it to the calendar date in the device's time zone (`dayOf`).
