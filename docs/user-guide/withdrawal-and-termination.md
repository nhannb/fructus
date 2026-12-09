# Withdrawal and termination

This page shows what breaking one term early would cost, and how to record an early withdrawal that has happened. To
find the cheapest way to raise an amount from all your terms, use the
[Need money? planner](liquidity-and-planning.md#i-need-money-before-my-deposits-mature) instead.
The [deposit lifecycle](deposit-lifecycle.md#3-early-withdrawal-and-termination) describes every early-withdrawal
scenario; the [specification](../dsl/specification.md#510-access-and-early-withdrawal-charges) defines every figure.

## Simulate breaking a term

Prerequisite: the term's status is `running`.

1. Open the term's menu (⋮) and choose **What if I break this term…**.
2. Set **On** to the day you would take it out. It defaults to today.

Expected result: the dialog shows what taking out the whole term, top-ups included, on that day would mean: an impact
preview and the detailed figures.

To try taking out **part** of a term, use its [money in and out](term-deposits.md#money-in-and-out-of-a-term): add a
*Money out* row, read the preview, and choose **Discard**. The preview shows the interest the part would settle; it
does not include charges.

The impact preview shows:

- **You get**: the cash breaking the term brings, after charges, and when it arrives;
- **Interest in total, after**: the interest the term ends with, less the charges;
- **Given up, with charges**: the difference from holding to maturity;
- a chart of the interest earned over the term as it is (dashed) and broken on that day (solid). On that day, the
  solid line drops to what the early-withdrawal rule pays, less the charges.

The detailed figures are:

| Line | Meaning |
|---|---|
| Interest if held to maturity | Expected interest, after tax. |
| Interest earned so far | Accrued interest, after tax. |
| Interest breaking it pays | The early-withdrawal rule's interest, after tax; never below 0. |
| Interest reduction (against maturity) | What breaking it pays less than holding to maturity. |
| Each charge | A fee, percentage or break cost from the contract, with how it was calculated; and, when the rule's penalty exceeds the interest earned, the part that comes out of principal. |
| Cost against holding to maturity | Interest reduction plus charges. |
| Cost against what was earned | Interest forfeited plus charges. |
| You would get | The principal plus the interest paid, minus charges; with the arrival date when the contract requires notice. |

![What if I break this term: the interest breaking it pays, what it gives up, and the cash it brings](../images/withdraw.png)

When the contract does not allow it (no early withdrawal, or a minimum holding period not yet passed), the dialog
states why, and its figures show what the rule would
pay if the bank agreed. **How this was worked out** lists the assumptions.

Nothing is recorded or moved: closing the dialog leaves everything as it was.

## Record an early withdrawal that happened

After the bank has paid out:

1. In Wealthfolio, record the money as the bank moved it (for example, a withdrawal from the cash account or a
   transfer), and the interest paid as an INTEREST activity on the term's account.
2. In Fructus:
   - When **part** was withdrawn, choose **Take money out** in the term's menu and record the amount and the day
     ([money in and out](term-deposits.md#money-in-and-out-of-a-term)). What stays in keeps earning from the term's
     start; the part taken out is settled on its day by the early-withdrawal rule.
   - When the **whole** deposit was withdrawn, **Delete** the term, or **Edit** it so that it ends on the withdrawal
     date.

Expected result: the term list and Liquidity view no longer count the money that left the deposit.
