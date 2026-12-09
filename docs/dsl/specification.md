# Rule language specification

This document specifies the Fructus rule language, **schema version 1**. It defines the structure of a rule pack and
the exact calculation that each rule field selects. The [vocabulary](vocabulary.md) lists every field with its type,
range and default. [Validation](validation.md) lists the errors. Terms such as *accrued interest* and *maturity date*
are defined in the [terminology](../concepts/terminology.md).

The keywords MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as defined in the
[terminology](../concepts/terminology.md#requirement-keywords).

## 1. Scope and conformance

The specification covers:

- the JSON structure of a rule pack and its rules;
- the meaning of every field, as a calculation that the engine (`@fructus/engine`) performs;
- the validation that a pack MUST pass before any of its rules is used.

A **conforming rule pack** is a JSON document that passes validation as defined in [validation](validation.md). The
engine MUST refuse a pack that does not conform, and MUST NOT use any part of it.

The reference implementation is `packages/engine/src/rule-schema.ts` (structure and validation) and
`packages/engine/src/interest.ts`, `daycount.ts`, `withdrawal.ts` (calculation). Where this document and the reference
implementation disagree, the disagreement is a defect: report it as an issue.

## 2. Data types

| Type | Definition | Example |
|---|---|---|
| string | A JSON string. | `"Term deposit"` |
| text | A string with 1 to 2,000 characters that is not only white space. | `"Interest at maturity"` |
| identifier | A string matching `^[a-z0-9][a-z0-9-]{0,63}$`: 1 to 64 lowercase letters, digits and hyphens, not starting with a hyphen. | `"vn-maturity"` |
| integer | A JSON number with no fractional part. | `12` |
| number | A finite JSON number. Rates and percentages are numbers. | `5.5` |
| decimal string | A string matching `^\d{1,20}(\.\d{1,12})?$`: an amount of 0 or more, with up to 20 integer and 12 fraction digits. Amounts are strings so that no precision is lost in JSON parsing. | `"125000000"` |
| signed decimal string | A decimal string that MAY start with `-`. Used only for expected figures in examples. | `"-922945"` |
| date | A string `YYYY-MM-DD` that names a real day of the Gregorian calendar. `2026-02-30` is not a date. A date has no time and no time zone. | `"2026-06-01"` |
| currency code | An ISO 4217 code: three uppercase letters. Validation checks the form, not that the currency exists. | `"VND"` |
| list | A JSON array with at most 50 items, unless the vocabulary states another limit. | `[12, 6]` |
| object | A JSON object. Only the fields listed for it are allowed. | `{ "withheldPct": 0 }` |

Percentages are written as numbers of percent: `5.5` means 5.5 %, not 0.055.

## 3. Document structure

A rule pack is one JSON object:

```text
pack
├── schemaVersion          1
└── rules[]                rule definitions
    ├── id, version, name, status, description?
    ├── calculation        method, compounding?, dayCount, payout
    ├── tax                withheldPct
    ├── rounding           decimals, mode
    ├── earlyWithdrawal    kind, and the fields of that kind
    ├── access?            early, noticeDays?, minHoldingDays?, partial?
    ├── penalties[]?       basis, and the field of that basis, untilMonths?, label?
    ├── sources[]?         title, url?
    ├── limitations[]?     text
    ├── examples[]?        principal, ratePct, start, months, asOf, expect, description?
    └── product?           localName?, keywords[]?, terms[]?, note?   (never changes a figure)
```

A field marked `?` is optional. Each field is defined in the [vocabulary](vocabulary.md).

A rule describes one product: how it calculates interest and, optionally, how it is sold (in its `product` block: its usual
term lengths, its local name, the keywords people search for it with and a note). The language has no country field
and no deposit-insurance limit, which belongs to a country's scheme rather than to a product. Built-in rules are kept in one file per country only to organise the
repository; nothing reads the file name.

### 3.1 Calculation parameters and descriptive metadata

Rule fields fall into two groups. A change to a **calculation parameter** can change a figure. A change to
**descriptive metadata** MUST NOT change any figure.

| Calculation parameters | Descriptive metadata |
|---|---|
| `calculation`, `tax`, `rounding`, `earlyWithdrawal`, `access`, `penalties` | `id`, `version`, `name`, `status`, `description`, `sources`, `limitations`, `examples`, and the `product` block (`localName`, `keywords`, `terms`, `note`) |

## 4. Identifiers and versions

1. A rule is identified by its `id` and `version` together. Within one pack, each `id`–`version` pair MUST be unique.
2. A rule's `version` MUST be raised whenever any calculation parameter changes. A published rule version MUST NOT be
   changed afterwards in any way that can change a figure.
3. Earlier versions SHOULD stay in the pack while deposits may use them. The built-in packs keep every version.
4. Where a pack holds several versions of one rule, the newest version describes the product as it is sold now: the
   add-on offers only the newest version of each rule as a template, and imports only the newest version.

[Compatibility](compatibility.md) explains how deposits keep their rule version when a newer one appears.

## 5. Calculation semantics

This section defines every figure that a rule produces. The notation is:

| Symbol | Meaning |
|---|---|
| *P* | Principal, a decimal amount above 0. |
| *R* | Nominal yearly rate in percent (5.5 for 5.5 %); *r* = *R* / 100. |
| *s* | Start date. |
| *N* | Term length in whole months, 1 to 600. |
| *m* | Maturity date. |
| *t* | Tax withheld, in percent (`tax.withheldPct`). |
| days(*a*, *b*) | The number of calendar days from date *a* to date *b*. |
| τ(*a*, *b*) | The year fraction from *a* to *b* under a day-count convention (5.2). |
| round(*x*) | *x* rounded to the rule's `rounding.decimals` with the rule's `rounding.mode` (5.6). |

### 5.1 Dates, boundaries and elapsed days

1. All dates are calendar dates without a time or a time zone. The engine computes with them in Coordinated Universal
   Time (UTC), so no time-zone offset or daylight-saving change can move a date.
2. days(*a*, *b*) is the count of midnights from *a* to *b*. days(`2026-06-01`, `2026-06-02`) = 1. A leap day
   (29 February) counts as one day like any other.
3. **Adding months.** *d* + *k* months is the same day of the month *k* months later. When that month has fewer days,
   the result is the month's last day. Example: `2026-01-31` + 1 month = `2026-02-28`; `2028-01-31` + 1 month =
   `2028-02-29`. Months are always added to the start date, never to a previous result, so a deposit started on the
   31st does not drift to the 28th for the rest of its term.
4. **Maturity date.** *m* = *s* + *N* months.
5. **Interval convention.** Interest accrues over intervals that **exclude their start and include their end**: the
   interval from *a* to *b* covers the days after *a* up to and including *b*. Consequently:
   - no interest accrues on the start date itself;
   - a deposit seen on its maturity date has earned all its interest;
   - one interest period ends on the same day that the next period starts, without overlap or gap.
6. **Whole months held.** monthsHeld(*s*, *x*) is the largest *n* such that *s* + *n* months ≤ *x*.
   monthsHeld(`2026-01-31`, `2026-02-28`) = 1.

### 5.2 Day-count conventions

τ(*a*, *b*) is 0 when *b* is on or before *a*. Otherwise it depends on `calculation.dayCount`:

| Value | Name | τ(*a*, *b*) |
|---|---|---|
| `act365` | Actual/365 (Fixed) | days(*a*, *b*) / 365, also in leap years |
| `act360` | Actual/360 | days(*a*, *b*) / 360 |
| `30/360` | 30/360 (US bond basis) | (360 (Y₂ − Y₁) + 30 (M₂ − M₁) + (D₂ − D₁)) / 360, after the adjustments below |

30/360 adjustments, applied in this order to the day-of-month numbers D₁ (of *a*) and D₂ (of *b*):

1. If D₁ is 31, D₁ becomes 30.
2. If D₂ is 31 and D₁ (after step 1) is 30 or 31, D₂ becomes 30.

The last day of February is not adjusted. 30/360 therefore counts `2026-01-31` to `2026-02-28` as 28 days.

**Leap years.** Under Actual/365, a period containing 29 February has one more day over the same 365, so a full
calendar year from 1 January 2028 has τ = 366/365. Under 30/360, every whole month counts 30 days, and a leap day
changes nothing. Under Actual/360, every actual day counts 1/360.

### 5.3 Simple interest

When `calculation.method` is `simple`, the interest from *a* to *b* is

> I(*a*, *b*) = *P* × *r* × τ(*a*, *b*)

### 5.4 Compound interest

When `calculation.method` is `compound`, let *n* be the number of compounding periods a year that
`calculation.compounding` names: `daily` 365, `monthly` 12, `quarterly` 4, `semiannual` 2, `annual` 1. The interest
from *a* to *b* is

> I(*a*, *b*) = *P* × ((1 + *r* / *n*)^(*n* × τ(*a*, *b*)) − 1)

The exponent *n* × τ MAY be fractional: a period that is not a whole number of compounding periods compounds for its
exact fraction. Interest compounds within a payout period only (5.5).

The **annual percentage yield** reported with a rule is *R* for simple interest and ((1 + *r* / *n*)^*n* − 1) × 100
for compound interest.

### 5.5 Payment schedule and payout

`calculation.payout` determines the dates on which interest is paid:

- `maturity`: one payment, on *m*.
- `monthly`, `quarterly`, `semiannual`, `annual`: let *k* be 1, 3, 6 or 12 months. Payments fall on *s* + *k*,
  *s* + 2*k*, … months, for every such date before *m*, and a last payment on *m*. The last period MAY be shorter than
  *k* months. A 13-month term paid quarterly has payments at 3, 6, 9 and 12 months and a last one-month period ending
  at 13 months.

Payment *i* covers the period from the previous payment date (or *s*) to its own date *d*ᵢ:

> exactᵢ = I(*d*ᵢ₋₁, *d*ᵢ)  
> grossᵢ = round(exactᵢ)

Interest that is paid out is not added to the principal: every period earns on the same *P*. Under compound interest
with periodic payout, interest compounds within each period and restarts from *P* in the next period.

### 5.6 Rounding and currency precision

round(*x*) keeps `rounding.decimals` decimal places using `rounding.mode`:

| Mode | Rule | 2.5 → | −2.5 → | 2.4 → |
|---|---|---|---|---|
| `half-up` | Nearest; a half rounds away from zero | 3 | −3 | 2 |
| `half-even` | Nearest; a half rounds to the even neighbour | 2 | −2 | 2 |
| `half-down` | Nearest; a half rounds toward zero | 2 | −2 | 2 |
| `up` | Away from zero | 3 | −3 | 3 |
| `down` | Toward zero (truncation) | 2 | −2 | 2 |

Rounding is applied at these points and nowhere else:

1. each payment's gross interest (5.5);
2. each net amount (5.7);
3. accrued interest of a period that has not ended (5.8);
4. the net early-withdrawal interest (5.9);
5. each early-withdrawal charge (5.10).

All intermediate values are exact decimals (5.12). The engine does **not** derive precision from the currency:
`rounding.decimals` alone decides it. A rule for a currency with cents SHOULD use `"decimals": 2`. All built-in rules
use `"decimals": 0` (whole units), which is exact for currencies without minor units, such as VND, JPY and KRW, and a
whole-unit approximation for the others.

### 5.7 Tax withheld

For a gross amount *g*:

> net = round(*g* × (100 − *t*) / 100)  
> tax = *g* − net

Net is rounded and tax is the remainder, so gross = tax + net exactly. Tax is applied to each payment separately,
to the accrued total as one amount (5.8), and to positive early-withdrawal interest (5.9). Tax is never applied to a
charge or to a negative amount.

### 5.8 Expected interest, accrued interest, maturity value and state

For a deposit seen on day *x* (the *as-of date*):

- **Expected interest** (gross, tax, net) is the sum of the gross, tax and net of every payment in the schedule.
  Expected interest does not depend on *x*.
- **Maturity value** is *P* + expected net interest.
- **Accrued through date** is *x* clamped to the term: *x̂* = *s* if *x* < *s*; *m* if *x* > *m*; otherwise *x*.
- **Accrued gross interest** is the sum of grossᵢ for every payment with *d*ᵢ ≤ *x̂*, plus round(I(*d*ⱼ, *x̂*)) for the
  running period, where *d*ⱼ is the last payment date on or before *x̂* (or *s*). Payments already paid out remain
  part of accrued interest.
- **Accrued net interest and tax** are obtained by applying 5.7 once to accrued gross interest. Accrued net can
  therefore differ by one rounding step from the sum of the individual payments' net amounts.
- **State**: `upcoming` when *x* < *s*; `running` when *s* ≤ *x* < *m*; `matured` when *x* ≥ *m*.
- **Days left**: max(0, days(*x*, *m*)). **Term days**: days(*s*, *m*).

### 5.9 Early-withdrawal interest

The interest that withdrawing the whole deposit on *x̂* pays is defined by `earlyWithdrawal.kind`. Let
*A* be accrued gross interest on *x̂* (5.8), and let

> simple(ρ) = *P* × max(ρ, 0) / 100 × τ₃₆₅(*s*, *x̂*)

where τ₃₆₅ is the Actual/365 year fraction. Early-withdrawal rates are applied as simple interest on Actual/365,
whatever the rule's own method and day count.

| Kind | Gross early-withdrawal interest |
|---|---|
| `none` | 0 |
| `demand` | simple(`rate`) |
| `fraction` | *A* × `pct` / 100 |
| `ratePenalty` | simple(*R* − `points`); a penalty above the rate gives 0, never a negative rate |
| `penaltyMonths` | *A* − *P* × *r* × *k* / 12, where *k* is `months`, or, when `byTerm` is given, the `months` of the first `byTerm` step (in ascending order of `upToMonths`) whose `upToMonths` ≥ *N*; if no step covers *N*, `months` |
| `tiered` | Let *h* be monthsHeld(*s*, *x̂*) when `by` is `months`, or 100 × days(*s*, *x̂*) / days(*s*, *m*) when `by` is `share`. Take the step with the largest `from` that is ≤ *h*. If there is one: simple(*R* × `keepPct` / 100). If there is none: simple(`floorRate`) |

`demand` and `none` are shorthand: an implementation MUST give them the figures of `tiered` with no steps and
`floorRate` equal to `rate` (0 for `none`), which the rows above do. The reference engine evaluates them that way
(`resolveEarly` in `packages/engine/src/rules.ts`), so every rate-for-the-time-held rule follows one path.

The net early-withdrawal interest is round(gross × (100 − *t*) / 100) when gross is above 0, and round(gross) otherwise.
Under `penaltyMonths`, gross can be below 0: the penalty is more than the interest earned and cuts into principal. A
negative amount is not taxed.

The early-withdrawal figure is calculated for any *x̂*, including the maturity date, because it states what the rule
would pay. When `access.early` is `not-allowed`, the figure states what the rule would pay if the bank agreed to an
early withdrawal.

### 5.10 Access and early-withdrawal charges

`access` and `penalties` apply to a **withdrawal simulation**: the engine's answer to "what if amount *W* is taken out
on date *x*?" (`simulateWithdrawal`). A simulation records nothing.

A simulated withdrawal is **refused**, with a reason, when any of the following holds:

1. *W* ≤ 0, or *W* > *P*, or *x* < *s*;
2. *x* < *m* and `access.early` is `not-allowed`;
3. *x* < *m* and *x* < *s* + `access.minHoldingDays` days;
4. *x* < *m*, *W* < *P*, and `access.partial` is absent;
5. *x* < *m*, *W* < *P*, and *W* < `partial.minAmount`, or *P* − *W* < `partial.minRemaining`, or *W* is not a whole
   multiple of `partial.increment`.

A refused simulation still reports its figures, as what the rule would pay if the bank agreed.

For *x* < *m*, each entry of `penalties` produces a charge unless `untilMonths` is set and monthsHeld(*s*, *x*) ≥
`untilMonths`:

| Basis | Charge |
|---|---|
| `fixed` | round(`amount`) |
| `withdrawn-pct` | round(*W* × `pct` / 100) |
| `annualized-bps` | round(*W* × `bps` / 10,000 × τ₃₆₅(*x*, *m*)): basis points a year of the amount withdrawn, for the time left to maturity |

The simulation calculates the interest figures of 5.8 and 5.9 on a deposit of principal *W* (the part withdrawn), and
reports:

| Figure | Definition |
|---|---|
| expected interest | expected net interest on *W* |
| interest to date | accrued net interest on *W* at *x* |
| recalculated interest | net early-withdrawal interest on *W* (5.9), or expected interest when *x* ≥ *m*; never below 0 |
| interest reduction | expected interest − recalculated interest |
| interest forfeited | interest to date − recalculated interest |
| charges | the charges above; when 5.9 gave a negative amount, an extra charge of that amount ("beyond-interest") |
| financial impact | interest reduction + charges: the cost against holding to maturity |
| cost now | interest forfeited + charges: the cost against what was already earned |
| proceeds | *W* + recalculated interest − charges |
| available on | *x* + `access.noticeDays` days |

A charge is never negative interest and is never posted as an interest payment.

### 5.11 Zero rate and zero principal

- A rate of 0 is valid. Every interest figure is then 0, and the maturity value equals the principal.
- A principal of 0 or less is invalid. The engine refuses the deposit with an error (`principal: above 0`); an
  `examples[].principal` of 0 fails validation.
- A tax of 100 % gives a net of 0 and a tax equal to the gross.

### 5.12 Decimal arithmetic

JavaScript numbers are binary floating-point values: 0.1 + 0.2 is not exactly 0.3, and such errors accumulate over a
payment schedule. The engine therefore performs every calculation with the `decimal.js` library at 34 significant
digits, the precision of IEEE 754 decimal128. Amounts and rates enter the engine as decimal strings or numbers and
are converted to decimals once. Powers with a fractional exponent (5.4) are evaluated to 34 significant digits.
Results are rounded only at the points listed in 5.6. A floating-point number appears only when the add-on displays a
result that the engine has already rounded.

### 5.13 Estimates and recorded transactions

Every figure in this section is a **projection** from the contract. A projection is not money received and is not a
guarantee of what a bank pays: a bank can round differently, count days differently, or apply terms that the rule does
not describe. **Received interest** is recorded only as an INTEREST activity in Wealthfolio (see the
[transaction model](../concepts/transaction-model.md)).

### 5.14 Top-ups

A **top-up** is money added to a deposit during its term. Top-ups are part of the deposit, not of its rule: the rule
language has no field for them, and a rule neither allows nor forbids them. Each top-up *j* has an amount *P*ⱼ, a day
*s*ⱼ with *s* < *s*ⱼ < *m*, and a rate *R*ⱼ (the deposit's *R* when none is given).

The deposit is calculated as **pieces**: the original amount (*P*, *R*, from *s*) and each top-up (*P*ⱼ, *R*ⱼ, from
*s*ⱼ). Every piece matures on the deposit's *m*. Iₚ(*a*, *b*) is the interest of piece *p* from max(*a*, *sₚ*) to
*b* by 5.3 or 5.4, or 0 when that start is not before *b*.

- **Payment dates** are the deposit's (5.5), counted from *s*. A top-up's first period runs from its own day to the
  next payment date.
- **Each payment** is one amount, rounded once: exactᵢ = Σₚ Iₚ(*d*ᵢ₋₁, *d*ᵢ); grossᵢ = round(exactᵢ). Tax applies
  to grossᵢ as in 5.7.
- **Accrued interest** for the running period is round(Σₚ Iₚ(*d*ⱼ, *x̂*)).
- **Principal** and the **maturity value** use *P* + Σ *P*ⱼ.
- **Early withdrawal** (5.9) holds each piece from its own day: the time-based kinds (`demand`, `ratePenalty`,
  `tiered`) sum their formula over the pieces that started before the withdrawal day, each with its own rate and
  holding period; `penaltyMonths` deducts Σₚ *P*ₚ × *R*ₚ/100 × *n*/12; `fraction` applies to the accrued total.
- A **partial withdrawal** (5.10) takes from every piece in proportion to its amount.

A bank can round each top-up's interest apart, or pay a top-up on its own dates; the figures then differ by those
rounding steps or that timing.

Example: *P* = 10,000 at 5 %, *s* = 2026-01-01, *N* = 12, simple interest, Actual/365, paid at maturity, whole units;
a top-up of 5,000 on 2026-07-01, 184 days before *m* = 2027-01-01. Expected gross =
round(10,000 × 0.05 × 365/365 + 5,000 × 0.05 × 184/365) = round(500 + 126.0274) = **626**. The test suite checks
this and the other top-up cases (`packages/engine/src/topups.test.ts`).

### 5.15 Withdrawals

A **withdrawal** is principal taken out of a deposit during its term. Like top-ups, withdrawals belong to the deposit,
not to its rule. Each withdrawal *k* has an amount *W*ₖ and a day *w*ₖ with *s* < *w*ₖ < *m*. *W*ₖ is above 0 and
less than what the deposit holds on *w*ₖ: the pieces started before *w*ₖ, less earlier withdrawals. Taking out all of
it closes the deposit, which is not a withdrawal.

Withdrawals are applied in date order. Withdrawal *k* takes from every piece started before *w*ₖ, in proportion to
what each still holds; the share taken from piece *p* is its **slice** *S*ₚₖ, and the slices add up to *W*ₖ
exactly (the last piece takes the rest). What a piece keeps to maturity is *K*ₚ = *P*ₚ − Σₖ *S*ₚₖ.

- **What stays in** earns as before, as if it had always been that size: for piece *p* and a period ending on *b*,
  the principal is *K*ₚ plus the slices still in on *b*. A slice is still in on a **payment** day *b* when
  *w*ₖ ≥ *b* (a payment on the withdrawal's day is on the whole amount), and on the day *x̂* of **accrued**
  interest when *w*ₖ > *x̂* (interest running on the withdrawal's day is not). Interest is linear in principal, so
  each piece's interest is one calculation by 5.3 or 5.4 on that principal.
- **The part taken out** (its slices, each held from its piece's start) is settled on *w*ₖ: it is calculated as a
  deposit of its own, with the deposit's *s*, *N* and rule. Its **rule interest** is the early-withdrawal interest
  of 5.9 on *w*ₖ, after tax; its **paid interest** is the net of its payments dated on or before *w*ₖ. The
  **settled interest** is rule interest − paid interest. It is below 0 when the rule takes back interest already
  paid, or principal.
- **Principal** and the **maturity value** use Σₚ *K*ₚ. Expected and accrued interest (5.8) are of what stays in;
  settled interest is reported apart, one figure per withdrawal.
- Charges (5.10) are not part of a recorded withdrawal: what the bank charged is recorded with the money.

Example: *P* = 10,000 at 5 %, *s* = 2026-01-01, *N* = 12, simple interest, Actual/365, paid at maturity, whole units,
early withdrawal at a demand rate of 0.1 %; 4,000 taken out on 2026-07-01, 181 days in. Expected gross =
round(6,000 × 0.05 × 365/365) = **300**. Settled interest = round(4,000 × 0.001 × 181/365) − 0 = round(1.9836) =
**2**. The test suite checks this and the other withdrawal cases (`packages/engine/src/withdrawals.test.ts`).

## 6. Worked examples

Each example below is also a file in [examples](examples/README.md), and the test suite checks every figure.

### 6.1 Simple interest at maturity

Rule `example-simple`: simple interest, Actual/365, paid at maturity, rounded to whole units, early withdrawal at a
demand rate of 0.1 %. Deposit: *P* = 100,000,000, *R* = 5.5, *s* = 2026-06-01, *N* = 12, seen on 2026-12-05.

1. *m* = 2026-06-01 + 12 months = 2027-06-01. days(*s*, *m*) = 365.
2. Expected gross = round(100,000,000 × 0.055 × 365/365) = **5,500,000**.
3. days(*s*, 2026-12-05) = 187. Accrued gross = round(100,000,000 × 0.055 × 187/365) = round(2,817,808.22…) =
   **2,817,808**.
4. Early withdrawal = round(100,000,000 × 0.001 × 187/365) = round(51,232.88…) = **51,233**.

### 6.2 Monthly compounding

Rule `example-compound`: monthly compounding, Actual/365, paid at maturity, rounded to cents (half-even), early
withdrawal pays 50 % of the interest accrued. Deposit: *P* = 10,000, *R* = 6, *s* = 2026-01-01, *N* = 12.

1. *m* = 2027-01-01; days = 365, so τ = 1 and *n* × τ = 12.
2. Expected gross = round(10,000 × ((1 + 0.06/12)^12 − 1)) = round(616.7781…) = **616.78**.
3. Early withdrawal on the maturity date = round(616.78 × 50 / 100) = **308.39**.

### 6.3 30/360 from the 31st

Rule `example-30-360`: simple interest, 30/360, paid at maturity, cents. Deposit: *P* = 1,000,000, *R* = 3.6,
*s* = 2026-01-31, *N* = 6, seen on 2026-03-31.

1. *m* = 2026-07-31. D₁ = 31 → 30; D₂ = 31 and D₁ = 30 → 30. τ = (30 × 6) / 360 = 0.5.
2. Expected gross = 1,000,000 × 0.036 × 0.5 = **18,000**.
3. To 2026-03-31: τ = (30 × 2 + 0) / 360 = 60/360. Accrued gross = **6,000**.
4. Early withdrawal at the 0.05 % demand rate on Actual/365: days = 59; 1,000,000 × 0.0005 × 59/365 = 80.821… →
   **80.82**.

### 6.4 Tax withheld

Rule `example-tax`: simple interest at maturity, 20.315 % withheld, whole units. Deposit: *P* = 1,000,000,
*R* = 0.5, *N* = 12.

1. Gross = 1,000,000 × 0.005 = 5,000.
2. Net = round(5,000 × 79.685 / 100) = round(3,984.25) = **3,984**. Tax = 5,000 − 3,984 = **1,016**.

### 6.5 Quarterly payout

Rule `example-quarterly` with the deposit of 6.1, paid quarterly. Payment dates: 2026-09-01, 2026-12-01, 2027-03-01,
2027-06-01, covering 92, 91, 90 and 92 days.

| Payment | Exact | Gross |
|---|---|---|
| 2026-09-01 | 1,386,301.37… | 1,386,301 |
| 2026-12-01 | 1,371,232.88… | 1,371,233 |
| 2027-03-01 | 1,356,164.38… | 1,356,164 |
| 2027-06-01 | 1,386,301.37… | 1,386,301 |
| **Total** | | **5,499,999** |

Rounding each payment loses one unit against the 5,500,000 of 6.1. On 2026-12-05, accrued gross is
1,386,301 + 1,371,233 + round(100,000,000 × 0.055 × 4/365) = 1,386,301 + 1,371,233 + 60,274 = **2,817,808**.

### 6.6 Months-of-interest penalty and charges

Rule `example-charges`: simple interest paid annually, cents, no early withdrawal allowed, early-withdrawal rule
"interest less 3 months' interest up to 12-month terms, 6 months' up to 36", a fixed 25 fee, and a break cost of
50 basis points a year in the first 12 months. Deposit: *P* = 20,000, *R* = 4, *s* = 2026-01-15, *N* = 24, seen on
2026-10-15.

1. The first annual payment is on 2027-01-15, after the as-of date. days(*s*, 2026-10-15) = 273. Accrued gross =
   round(20,000 × 0.04 × 273/365) = **598.36**.
2. *N* = 24 is covered by the step `upToMonths: 36`, so *k* = 6. Penalty = 20,000 × 0.04 × 6/12 = 400.
3. Early-withdrawal interest = 598.36 − 400 = **198.36**.
4. A simulation of a full withdrawal on that date is refused (`access.early` is `not-allowed`). If the bank agreed,
   the charges would be the 25 fee plus a break cost of round(20,000 × 50/10,000 × τ₃₆₅(2026-10-15, 2028-01-15)) =
   round(100 × 457/365) = 125.21.

## 7. A complete rule pack

```json
{
  "schemaVersion": 1,
  "rules": [
    {
      "id": "vn-maturity",
      "version": 1,
      "name": "Term deposit, interest at maturity",
      "status": "community",
      "description": "Simple interest on Actual/365, paid with the principal at maturity.",
      "calculation": { "method": "simple", "dayCount": "act365", "payout": "maturity" },
      "tax": { "withheldPct": 0 },
      "rounding": { "decimals": 0, "mode": "half-up" },
      "earlyWithdrawal": { "kind": "demand", "rate": 0.1 },
      "limitations": ["Some banks pay the demand rate only after the first 7 days."],
      "examples": [
        {
          "description": "100,000,000 at 5% for 12 months, seen after six months",
          "principal": "100000000", "ratePct": "5", "start": "2026-01-01", "months": 12, "asOf": "2026-07-01",
          "expect": { "accruedGross": "2479452", "expectedGross": "5000000", "expectedNet": "5000000", "earlyWithdrawalNet": "49589" }
        }
      ],
      "product": {
        "localName": "Tiền gửi có kỳ hạn (lãi cuối kỳ)",
        "keywords": ["lãi cuối kỳ", "tiết kiệm"],
        "terms": [12, 1, 3, 6],
        "note": "Rates and the demand rate vary by bank."
      }
    }
  ]
}
```
