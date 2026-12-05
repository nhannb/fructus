# Rule language examples

This directory contains complete rule packs. The test `packages/engine/src/docs-examples.test.ts` checks every file:
each valid pack must validate and every figure in its worked examples must equal the engine's result; each pack in
`invalid/` must fail with exactly the errors listed in `invalid/expected-errors.json`. An example that drifts from the
implementation therefore fails the test suite.

All examples are `generic` rules that describe no real bank's product. Their figures illustrate the language; they are
not product information.

## Valid packs

| File | Demonstrates | Specification |
|---|---|---|
| [`simple-fixed-term.json`](simple-fixed-term.json) | Simple interest, Actual/365, paid at maturity, whole units; early withdrawal at a demand rate | [6.1](../specification.md#61-simple-interest-at-maturity) |
| [`compound-fixed-term.json`](compound-fixed-term.json) | Monthly compounding, cents with half-even rounding; early withdrawal keeps 50 % of accrued interest | [6.2](../specification.md#62-monthly-compounding) |
| [`thirty-360-day-count.json`](thirty-360-day-count.json) | The 30/360 day count from the 31st of a month | [6.3](../specification.md#63-30360-from-the-31st) |
| [`tax-withholding.json`](tax-withholding.json) | 20.315 % tax withheld; a tiered early-withdrawal rule by months held | [6.4](../specification.md#64-tax-withheld) |
| [`quarterly-payout.json`](quarterly-payout.json) | Interest paid quarterly with per-payment rounding; early withdrawal at the rate less 0.5 points | [6.5](../specification.md#65-quarterly-payout) |
| [`early-withdrawal-charges.json`](early-withdrawal-charges.json) | Early withdrawal not allowed; a months-of-interest penalty by term length; a fixed fee and a break cost; a preset with deposit insurance | [6.6](../specification.md#66-months-of-interest-penalty-and-charges) |
| [`instant-access-term.json`](instant-access-term.json) | Daily compounding paid monthly, with full early access and partial withdrawals | [below](#instant-access-term) |

### Instant-access term

The rule language cannot describe a flexible savings account, because every deposit has a fixed term (see
[what the language cannot express](../index.md#what-the-language-cannot-express)). `instant-access-term.json` is the
closest approximation: a 12-month deposit whose early withdrawal keeps all accrued interest (`"kind": "fraction",
"pct": 100`), with no notice, and with partial withdrawals of at least 100 that leave at least 1,000 in the deposit.
A real savings account whose balance or rate changes during the year cannot be represented this way.

## Invalid packs

| File | Error kind |
|---|---|
| [`invalid/not-json.json`](invalid/not-json.json) | JSON syntax error |
| [`invalid/unsupported-schema-version.json`](invalid/unsupported-schema-version.json) | Unsupported schema version |
| [`invalid/unknown-field.json`](invalid/unknown-field.json) | Unknown field (an attempt to add a script) |
| [`invalid/missing-required-field.json`](invalid/missing-required-field.json) | Missing required field |
| [`invalid/wrong-type.json`](invalid/wrong-type.json) | Wrong type (a number written as a string) |
| [`invalid/invalid-enum-value.json`](invalid/invalid-enum-value.json) | Invalid enumeration value |
| [`invalid/out-of-range.json`](invalid/out-of-range.json) | Value out of range |
| [`invalid/compounding-on-simple-interest.json`](invalid/compounding-on-simple-interest.json) | Unsupported combination of fields |
| [`invalid/invalid-example-date.json`](invalid/invalid-example-date.json) | Invalid calendar date |
| [`invalid/missing-rule-reference.json`](invalid/missing-rule-reference.json) | Preset refers to a rule version that is not in the pack |

[Validation](../validation.md#error-kinds) shows the error message of each file.

## Checking a file yourself

```bash
npm run validate-rules -- docs/dsl/examples/simple-fixed-term.json
```
