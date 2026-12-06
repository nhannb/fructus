# Rule language vocabulary

This page lists every object, field and enumeration value of the rule language, schema version 1. The list is
exhaustive: a field or value that is not on this page is refused by validation. The
[specification](specification.md) defines the data types used below (text, identifier, decimal string, date) and
the calculation that each calculation parameter selects.

**Compatibility, for every item on this page.** Every item was introduced in schema version 1. Every field in the
*calculation parameter* objects (`calculation`, `tax`, `rounding`, `earlyWithdrawal`, `access`, `penalties`) can change
a figure: a rule author MUST raise the rule's `version` when changing any of them (see
[compatibility](compatibility.md)). Changing a descriptive field does not require a new version.

Column meanings: **Req.** is "yes" when the field must be present. **Default** is the behaviour when an optional field
is absent; "—" means the field has no default because it is required or purely descriptive.

## Pack

The top-level object of a rule file.

| Field | Type | Req. | Default | Allowed values | Constraints | Meaning |
|---|---|---|---|---|---|---|
| `schemaVersion` | integer | yes | — | `1` | Exactly 1 | The version of this language the file is written in. |
| `rules` | list of [Rule](#rule) | yes | — | — | At most 50; each `id`–`version` pair unique | The rule definitions. MAY be empty. |

A pack has no other field: there is no pack-level country and no separate product object.

```json
{ "schemaVersion": 1, "rules": [] }
```

## Rule

| Field | Type | Req. | Default | Allowed values | Constraints | Meaning |
|---|---|---|---|---|---|---|
| `id` | identifier | yes | — | — | `^[a-z0-9][a-z0-9-]{0,63}$` | The rule's name for references. Stable across versions. |
| `version` | integer | yes | — | 1 to 1,000,000 | Whole number | Raised whenever a calculation parameter changes. |
| `name` | text | yes | — | — | 1 to 2,000 characters | A human-readable name. |
| `status` | string | yes | — | `generic`, `community`, `verified` | — | How far the rule has been checked; see [status](#status). |
| `description` | text | no | none | — | 1 to 2,000 characters | A short explanation of the rule. |
| `calculation` | [Calculation](#calculation) | yes | — | — | — | Method, day count and payout. |
| `tax` | [Tax](#tax) | yes | — | — | — | Tax withheld. |
| `rounding` | [Rounding](#rounding) | yes | — | — | — | Rounding of each amount. |
| `earlyWithdrawal` | [Early withdrawal](#early-withdrawal) | yes | — | — | — | Interest paid on early withdrawal. |
| `access` | [Access](#access) | no | Early withdrawal allowed, of the whole deposit only, without notice or minimum holding period | — | — | Whether and how money can leave before maturity. |
| `penalties` | list of [Penalty](#penalty) | no | No charges | — | At most 50 | Charges for early withdrawal, apart from interest. |
| `sources` | list of [Source](#source) | no | No sources | — | At most 50 | Where the rule's terms come from. |
| `limitations` | list of text | no | None stated | — | At most 50; each 1 to 2,000 characters | What the rule leaves out or simplifies. |
| `examples` | list of [Example](#example) | no | No examples | — | At most 50 | Worked examples that the engine checks. |
| `product` | [Product](#product) | no | No product details | — | — | What the product is called and how it is sold. Never changes a figure. |

### Status

| Value | Meaning |
|---|---|
| `generic` | Describes no particular product; a neutral starting point. The add-on always lists generic built-in rules. |
| `community` | Contributed from public descriptions of a typical product, not checked against one bank's terms. |
| `verified` | Checked against authoritative terms. A `verified` rule SHOULD list `sources` and SHOULD have an example from the bank's own figures. The built-in library's tests require every `verified` built-in rule to have at least one source. |

## Calculation

| Field | Type | Req. | Default | Allowed values | Constraints | Meaning |
|---|---|---|---|---|---|---|
| `method` | string | yes | — | `simple-interest`, `compound-interest` | — | Simple or compound interest ([5.3](specification.md#53-simple-interest), [5.4](specification.md#54-compound-interest)). |
| `compounding` | string | when `method` is `compound-interest` | — | `daily`, `monthly`, `quarterly`, `semiannual`, `annual` | Required for `compound-interest`; MUST be absent for `simple-interest` | Compounding periods a year: 365, 12, 4, 2, 1. |
| `dayCount` | string | yes | — | `act365`, `act360`, `30/360` | — | Day-count convention ([5.2](specification.md#52-day-count-conventions)). |
| `payout` | string | yes | — | `maturity`, `monthly`, `quarterly`, `semiannual`, `annual` | — | When interest is paid ([5.5](specification.md#55-payment-schedule-and-payout)). Periods are 1, 3, 6 and 12 months. |

```json
{ "method": "compound-interest", "compounding": "monthly", "dayCount": "act365", "payout": "maturity" }
```

## Tax

| Field | Type | Req. | Default | Allowed values | Constraints | Meaning |
|---|---|---|---|---|---|---|
| `withheldPct` | number | yes | — | 0 to 100 | — | Percentage of each gross amount withheld at source ([5.7](specification.md#57-tax-withheld)). |

```json
{ "withheldPct": 20.315 }
```

## Rounding

| Field | Type | Req. | Default | Allowed values | Constraints | Meaning |
|---|---|---|---|---|---|---|
| `decimals` | integer | yes | — | 0 to 12 | Whole number | Decimal places kept: 0 for whole units, 2 for cents. |
| `mode` | string | yes | — | `half-up`, `half-even`, `half-down`, `up`, `down` | — | How a value between two steps is rounded ([5.6](specification.md#56-rounding-and-currency-precision)). |

```json
{ "decimals": 2, "mode": "half-even" }
```

## Early withdrawal

An object whose `kind` selects one of six forms. Each form allows only the fields listed for it.

| Kind | Fields (all required) | Meaning ([5.9](specification.md#59-early-withdrawal-interest)) |
|---|---|---|
| `none` | — | No interest is paid. |
| `demand` | `rate`: number, 0 to 100 | The demand rate, in percent, as simple interest for the time held. |
| `fraction` | `pct`: number, 0 to 100 | This percentage of the interest accrued. |
| `ratePenalty` | `points`: number, 0 to 100 | The contract rate less this many percentage points, as simple interest for the time held. |
| `penaltyMonths` | `months`: number, 0 to 120; optionally `byTerm` | The interest accrued less this many months' interest. The result can be below 0. |
| `tiered` | `by`, `steps`, `floorRate` | A share of the contract rate, by how long the deposit was held. |

`demand` and `none` are shorthand for the most common contracts. Each means the same as a `tiered` rule with no steps,
and gives identical figures: `{ "kind": "demand", "rate": 0.1 }` is `{ "kind": "tiered", "by": "months", "floorRate":
0.1, "steps": [] }`, and `none` is the same with `floorRate` 0. Write the shorthand when the contract says it.

`penaltyMonths.byTerm` is an optional list (at most 50) of objects, each with both fields required:

| Field | Type | Allowed values | Meaning |
|---|---|---|---|
| `upToMonths` | integer | 1 to 600 | The step applies to terms of at most this many months. |
| `months` | number | 0 to 120 | Months of interest deducted for such terms. |

`tiered` fields:

| Field | Type | Allowed values | Meaning |
|---|---|---|---|
| `by` | string | `months`, `share` | Measure the time held in whole months, or as a percentage of the term. |
| `steps` | list (at most 50) | Objects with `from` and `keepPct`, both required | The step with the largest `from` reached applies. MAY be empty: then `floorRate` always applies. |
| `steps[].from` | number | 0 to 600 when `by` is `months`; 0 to 100 when `by` is `share` | The time held from which the step applies. |
| `steps[].keepPct` | number | 0 to 100 | The percentage of the contract rate paid. |
| `floorRate` | number | 0 to 100 | The rate, in percent, paid before the first step is reached. |

```json
{ "kind": "penaltyMonths", "months": 12, "byTerm": [{ "upToMonths": 12, "months": 3 }, { "upToMonths": 36, "months": 6 }] }
```

```json
{ "kind": "tiered", "by": "months", "floorRate": 0.2, "steps": [{ "from": 6, "keepPct": 50 }, { "from": 12, "keepPct": 70 }] }
```

## Access

| Field | Type | Req. | Default | Allowed values | Constraints | Meaning |
|---|---|---|---|---|---|---|
| `early` | string | yes | — | `allowed`, `not-allowed` | — | Whether the contract allows any withdrawal before maturity. |
| `noticeDays` | integer | no | 0 | 0 to 365 | Whole number | Days between asking and receiving the money. |
| `minHoldingDays` | integer | no | 0 | 0 to 3,650 | Whole number | No withdrawal is allowed before this many days have passed. |
| `partial` | object | no | Only the whole deposit can be withdrawn early | — | Fields below, all optional | Allows partial withdrawals, on conditions. |
| `partial.minAmount` | decimal string | no | No minimum | 0 or more | — | The smallest amount one withdrawal may take. |
| `partial.minRemaining` | decimal string | no | No minimum | 0 or more | — | The amount that must remain in the deposit after a withdrawal. |
| `partial.increment` | decimal string | no | Any amount | 0 or more | — | Withdrawals must be whole multiples of this amount. |

```json
{ "early": "allowed", "noticeDays": 7, "partial": { "minAmount": "1000", "minRemaining": "5000", "increment": "100" } }
```

## Penalty

A list item whose `basis` selects one of three forms. Each form has exactly one required value field.

| Basis | Value field | Type | Allowed values | Charge ([5.10](specification.md#510-access-and-early-withdrawal-charges)) |
|---|---|---|---|---|
| `fixed` | `amount` | decimal string | 0 or more | A fixed amount in the deposit's currency. |
| `withdrawn-pct` | `pct` | number | 0 to 100 | A percentage of the amount withdrawn. |
| `annualized-bps` | `bps` | number | 0 to 10,000 | Basis points a year of the amount withdrawn, for the time left to maturity (a simple break cost). |

Optional fields for every basis:

| Field | Type | Default | Allowed values | Meaning |
|---|---|---|---|---|
| `untilMonths` | integer | Always applies | 1 to 600 | The charge applies only when fewer than this many whole months have been held. |
| `label` | text | "Early withdrawal fee" (`fixed`, `withdrawn-pct`); "Break cost" (`annualized-bps`) | 1 to 2,000 characters | The contract's name for the charge. |

```json
[{ "basis": "fixed", "amount": "25", "label": "Early closure fee" }, { "basis": "annualized-bps", "bps": 50, "untilMonths": 12 }]
```

## Source

| Field | Type | Req. | Allowed values | Meaning |
|---|---|---|---|---|
| `title` | text | yes | 1 to 2,000 characters | The document's title, such as "Bank X deposit terms, article 5". |
| `url` | string | no | `https://` followed by 1 to 500 non-space characters | Where the document can be read. Other schemes, including `http:` and `javascript:`, are refused. |

## Example

A worked example states a deposit and the figures the rule MUST produce for it. The test suite and the
`validate-rules` command run every example (see [validation](validation.md#worked-examples)).

| Field | Type | Req. | Allowed values | Meaning |
|---|---|---|---|---|
| `description` | text | no | 1 to 2,000 characters | What the example shows. |
| `principal` | decimal string | yes | Above 0 | The principal. |
| `ratePct` | decimal string | yes | 0 or more | The nominal yearly rate, in percent. |
| `start` | date | yes | A real calendar date | The start date. |
| `months` | integer | yes | 1 to 600 | The term length. |
| `asOf` | date | yes | A real calendar date | The day on which accrued and early-withdrawal figures are taken. |
| `expect` | object | yes | Fields below, all optional | The figures, as signed decimal strings written exactly as the engine prints them (`"5500000"`, `"616.78"`). |
| `expect.accruedGross` | signed decimal string | no | — | Accrued gross interest on `asOf` ([5.8](specification.md#58-expected-interest-accrued-interest-maturity-value-and-state)). |
| `expect.expectedGross` | signed decimal string | no | — | Expected gross interest. |
| `expect.expectedNet` | signed decimal string | no | — | Expected net interest. |
| `expect.earlyWithdrawalNet` | signed decimal string | no | — | Net early-withdrawal interest on `asOf` ([5.9](specification.md#59-early-withdrawal-interest)); MAY be negative. |

Examples have no currency: the engine runs them in the currency code `XXX` ("no currency").

## Product

The optional `product` object describes the product rather than the calculation. Its fields MUST NOT change any
figure; the test suite checks that a rule converts to the same calculation with or without them. Every field is
optional, and the object allows only these fields.

Keeping them in their own object leaves the rule's top level to the calculation and the rule's own description, so
it is clear what can change a figure. Files written by add-on 0.4 and 0.5 had these fields at the top of the rule;
there they are refused with `moved to …product.<field>` (see [validation](validation.md)).

| Field | Type | Default | Allowed values | Constraints | Use in the add-on |
|---|---|---|---|---|---|
| `localName` | text | none | — | 1 to 2,000 characters | The product's name in its own language. Shown in a template's details; searched. |
| `keywords` | list of strings | none | — | At most 50; each 1 to 60 characters, not blank | Other names people search with, so that "FD", "CD" or "tiết kiệm" find the template. |
| `terms` | list of integers | `[12]` | 1 to 600 each | 1 to 50 items | Usual term lengths in months: one-tap choices in the **Add term** wizard; the first is the default. |
| `depositInsurance` | object | No limit known | `{ "limit": decimal string, "currency": currency code }` | Both fields required | Deposit insurance per depositor per bank: the limit for the deposit-insurance warning, compared only with terms on accounts in that currency. |
| `note` | text | none | — | 1 to 2,000 characters | What varies by bank, and what the rule leaves out. Shown in a template's details. |

```json
"product": {
  "localName": "スーパー定期", "keywords": ["定期預金", "time deposit"], "terms": [12, 1, 3, 6, 24],
  "depositInsurance": { "limit": "10000000", "currency": "JPY" }, "note": "Rates vary by bank."
}
```
