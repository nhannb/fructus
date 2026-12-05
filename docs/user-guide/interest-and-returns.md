# Interest and returns

This page explains the interest figures that the add-on shows, how the bank's payments are matched to them, and how to
record interest. [How interest is calculated](../concepts/interest-calculation.md) explains where the figures come
from.

## The figures

| Figure | Where | Meaning |
|---|---|---|
| In terms | Summary card, account header | Principal of all terms, per currency. |
| Earned so far | Summary card, table | Accrued interest up to today, net of tax: a projection. |
| At maturity | Summary card, table | Expected interest for the whole term, net of tax: a projection. |
| If broken | Table, running terms | Net interest that withdrawing the whole term today would pay, under its early-withdrawal rule. Below 0 when a penalty exceeds the interest earned. |
| APY | Table | The yearly yield once compounding is counted. |
| Expected interest, accrued so far, received | Liquidity view | The three kinds of interest side by side for one currency. *Received* is the sum of INTEREST activities matched to terms. |
| Average rate | Liquidity view | Principal-weighted average nominal rate. |
| Yield after tax, after inflation | Liquidity view | See [liquidity](../concepts/liquidity.md#yield-after-tax-and-after-inflation). |

Every figure is per currency. Expected and accrued interest are estimates from the rules entered, not a guarantee of
what a bank pays. Each payment is rounded as the rule says, so a bank that rounds differently can pay a few units more
or less.

The add-on shows no return on investment or growth history: it does not track performance over time.

## How the bank's payment is recognised

When a payment falls due, the add-on looks for an INTEREST activity on the term's account dated from 7 days before
to 31 days after the payment date, and takes the one closest in amount to the payment, net or gross. Each activity
counts for one payment only. The [transaction model](../concepts/transaction-model.md#received-interest) gives the
exact rule.

To make a payment recognisable, record the bank's interest in Wealthfolio:

- on the **same cash account** as the term;
- as activity type **Interest**;
- dated on or near the day the bank paid;
- with the amount the bank paid (net or gross).

## Record interest from the add-on

Use this when the bank's interest does not reach Wealthfolio by import or sync.

Prerequisites:

- Settings → General → **Offer to record interest** is on.
- The term has a payment that is due and has no matching INTEREST activity: the final payment of a `waiting` or
  `late` term, or a periodic payment that is more than *late-after* days overdue.

Steps:

1. Open the term's menu (⋮).
2. Choose **Record interest** *amount* (*date*).

Expected result: Wealthfolio has one new INTEREST activity on the term's account, dated on the payment date, with the
gross interest as its amount and the tax withheld as its tax; the toast says "Interest recorded"; the term shows as
paid. Recording the same payment again is refused, and an activity already created for it (for example on another
device) is found and adopted instead ("Interest was recorded already: found it").

Do not use **Record** for interest that also arrives by import or sync: both would be counted.
