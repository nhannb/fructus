# How interest is calculated

This page explains, without formulas, how Fructus turns a deposit and its rule into interest figures. The
[rule language specification](../dsl/specification.md#5-calculation-semantics) gives the exact formulas and worked
examples; this page is the introduction to them.

## Inputs

A calculation needs five things about the deposit and one rule:

| Input | Example |
|---|---|
| Principal | 100,000,000 VND |
| Nominal yearly rate | 5.5 % |
| Start date | 1 June 2026 |
| Term length | 12 months |
| Currency | VND (from the Wealthfolio account) |
| Rule | Simple interest, Actual/365, paid at maturity, no tax, rounded to whole dong |

A deposit can also have **top-ups**: amounts added during the term, each with its own day and, optionally, its own
rate. Each earns interest from its own day and matures with the deposit; each payment adds the interest of every part
and is rounded once ([specification](../dsl/specification.md#514-top-ups)).

The engine calculates nothing else: it does not know the bank, the depositor's tax position or the market rate.

## Steps

1. **Maturity date.** The engine adds the term length in months to the start date: 1 June 2026 + 12 months =
   1 June 2027.
2. **Payment dates.** From the payout frequency, the engine lists the dates on which interest is paid: here only the
   maturity date. A deposit paid quarterly has four payment dates.
3. **Interest per payment.** For each period between payment dates, the engine converts the period into a fraction of
   a year with the day-count convention (365 days / 365 = 1), and applies the rate: simply (principal × rate ×
   fraction) or with compounding. Here: 100,000,000 × 5.5 % × 1 = 5,500,000.
4. **Rounding.** The engine rounds each payment to the rule's decimal places. Banks pay rounded amounts, so a
   projection must round where the bank rounds.
5. **Tax.** The engine withholds the rule's tax percentage from each payment, rounds the net amount, and treats the
   rest as tax.
6. **Totals.** Expected interest is the sum of all payments. Accrued interest is the sum of the payments already due
   plus the interest of the running period up to today.

## What the figures mean

- **Expected interest** answers "what will this deposit pay if I keep it to maturity?"
- **Accrued interest** answers "what has this deposit earned so far, paid out or not?" On day 187 of the example,
  it is 100,000,000 × 5.5 % × 187/365 = 2,817,808.
- **Early-withdrawal interest** answers "what would I receive in interest if I withdrew everything today?" It
  follows the rule's early-withdrawal rule, such as a low demand rate for the time held.
- **Maturity value** answers "how much will come back at maturity?": principal plus expected net interest.

All four are **projections**. They are estimates calculated from the terms entered. A bank can pay a different
amount, for example because it rounds daily, counts days differently, or applies a condition that the rule does not
describe. Only an INTEREST activity in Wealthfolio records what a bank actually paid.

## Why decimal arithmetic

Ordinary computer numbers cannot represent most decimal fractions exactly: 0.1 + 0.2 gives 0.30000000000000004. Over
a schedule of payments such errors can change a rounded result. The engine therefore computes with exact decimals
(34 significant digits) and rounds only where the rule says. The [specification](../dsl/specification.md#512-decimal-arithmetic)
describes the arithmetic, and [calculation engine](../architecture/calculation-engine.md) describes the code.

## Dates and time zones

Fructus works with calendar dates, not instants. Each date is a `YYYY-MM-DD` value with no time zone, so a deposit
started on 1 June starts on 1 June for every user, wherever they are. "Today" is the date in the time zone of the
device that runs Wealthfolio. Wealthfolio stores an activity's date as an instant at local midnight; the add-on reads
the date back in the device's time zone.
