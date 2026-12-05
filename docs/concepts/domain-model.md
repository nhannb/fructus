# Domain model

This page describes the objects that Fructus works with, which part of the system owns each one, and how they relate.
Terms are defined in the [terminology](terminology.md). [Persistence](../architecture/persistence.md) gives the stored
format of each object.

## Ownership

Fructus runs inside Wealthfolio and never keeps a second copy of a balance that Wealthfolio already keeps.

| Object | Owner | Source of truth | Fructus access |
|---|---|---|---|
| Cash account (name, currency, archived or not) | Wealthfolio | Wealthfolio database | Read |
| Account balance | Wealthfolio | Wealthfolio's latest valuation | Read |
| INTEREST activity (received interest) | Wealthfolio | Wealthfolio database | Read; create one only on **Record** |
| Base currency | Wealthfolio | Wealthfolio settings | Read once |
| Term (the deposit contract) | Fructus add-on | Add-on storage, key `terms` | Read and write |
| Settings, own templates, custom field definitions | Fructus add-on | Add-on storage, key `settings` | Read and write |
| Posting log | Fructus add-on | Add-on storage, key `postings` | Read and append |
| Built-in rules and presets | Fructus engine | `packages/engine/rules/*.json`, shipped in the add-on | Read |
| Expected interest, accrued interest, maturity value, liquidity, early-withdrawal figures | Nobody: derived | Recalculated on every view | — |

A term is a **record of a contract**. It is not a ledger entry and it is not money: creating, renewing or deleting a
term moves no money and changes no Wealthfolio balance. Wealthfolio's cash account balance remains the only balance.

## Diagram

```mermaid
classDiagram
  direction LR
  class Account {
    <<Wealthfolio>>
    id
    name
    currency
    accountType = CASH
  }
  class InterestActivity {
    <<Wealthfolio>>
    id
    accountId
    activityDate
    amount, gross
    tax
    metadata.fructus.key
  }
  class Term {
    <<add-on, stored>>
    id
    accountId
    amount, the principal
    rate, percent a year
    start
    months
    templateId
    rules, Custom only
    fields
    history[]
  }
  class RuleSnapshot {
    <<add-on, stored>>
    ruleId
    ruleVersion
    rules
  }
  class Template {
    <<add-on>>
    id
    name
    rules
    terms[]
    insured
    version, own templates
  }
  class RuleDefinition {
    <<engine, rule language>>
    id
    version
    calculation
    tax
    rounding
    earlyWithdrawal
    access
    penalties
  }
  class ProductPreset {
    <<engine, rule language>>
    id
    rule id and version
    terms[]
    depositInsurance
  }
  class PostingRecord {
    <<add-on, stored>>
    key
    hostTransactionId
    gross, tax, net
  }
  class CalculationResult {
    <<engine, derived>>
    expected
    accrued
    earlyWithdrawal
    expectedMaturityAmount
    payments[]
  }
  Account "1" --> "*" Term : holds
  Account "1" --> "*" InterestActivity : records
  Term "1" --> "0..1" RuleSnapshot : keeps
  Term "*" --> "1" Template : created from
  Template "1" ..> "0..1" ProductPreset : built-in from
  ProductPreset "*" --> "1" RuleDefinition : refers to a version of
  Term ..> CalculationResult : calculated as
  PostingRecord "1" --> "1" InterestActivity : created
  InterestActivity ..> Term : matched to a payment of
```

Reading the diagram:

- A Wealthfolio **cash account** holds any number of **terms**. A term belongs to exactly one account and takes the
  account's currency.
- A term is created from a **template**. A built-in template is a **product preset** of the engine; a preset refers to
  one **rule definition** by identifier and version. An own template has its rules inline.
- A term keeps a **rule snapshot** of its template's rules (none for Custom rules), so its figures do not change when
  the template changes. See [compatibility](../dsl/compatibility.md).
- The **calculation result** (expected and accrued interest, early-withdrawal interest, payment schedule) is derived
  from the term and its snapshot every time it is needed. It is never stored.
- An **INTEREST activity** in Wealthfolio is matched to one expected payment of one term. When the add-on created the
  activity itself (**Record**), a **posting record** links the payment's key to the activity.

## Calculation parameters and metadata

Fructus keeps calculation parameters and descriptive metadata apart, so that editing a description can never change a
figure.

| Calculation parameters | Descriptive metadata |
|---|---|
| Term: `amount`, `rate`, `start`, `months`; the term's rules (snapshot or Custom) | Term: `fields` (Bank, Note and the user's own fields), `history` |
| Rule: `calculation`, `tax`, `rounding`, `earlyWithdrawal`, `access`, `penalties` | Rule: name, status, description, sources, limitations; preset: local name, keywords, note, usual terms, deposit-insurance limit |

The deposit-insurance limit is metadata: it produces a warning, never a figure.

## Interest: expected, accrued and received

| Kind | Nature | Where it comes from |
|---|---|---|
| Expected interest | Projection | The engine, from the term and its rules, for the whole term |
| Accrued interest | Projection | The engine, up to the current date |
| Received interest | Fact | INTEREST activities in Wealthfolio, matched to expected payments |

The add-on shows the three side by side and never adds one to another. [Interest calculation](interest-calculation.md)
explains the first two; the [transaction model](transaction-model.md) explains the third.

## Withdrawal conditions

The rule's `access` and `penalties` fields capture a contract's withdrawal conditions: whether early withdrawal is
allowed, the notice period, the minimum holding period, partial-withdrawal limits and charges. The add-on uses them in
the [early-withdrawal simulation](../user-guide/withdrawal-and-termination.md), in [liquidity](liquidity.md), and in the
emergency withdrawal planner.

## Multiple currencies

Every term has the currency of its account. Fructus never adds amounts in different currencies: every total is per
currency, and every view that shows totals shows one line per currency or lets the user pick a currency. The engine
can convert an amount only at an exchange rate that the caller provides explicitly (`convert`); the add-on never
converts, and Fructus never looks up an exchange rate.
