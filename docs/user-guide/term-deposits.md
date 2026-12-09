# Term deposits

This page explains how terms are listed, what each column means, and how to add money to a term or take some out, edit it or
delete it. Creating a term is described in [your first deposit](../getting-started/first-deposit.md); renewing, closing and
early withdrawal in the [deposit lifecycle](deposit-lifecycle.md).

## Where a term is recorded

Every term sits on one Wealthfolio cash account, and takes that account's currency. The **Terms** view shows one card
per account that has terms. The card's header shows the principal in terms against the account's latest balance in
Wealthfolio:

- **fits**: the principal of the terms on the account is at most the balance;
- **more than the balance**: the terms add up to more than the balance. Either a term is on the wrong account, or the
  balance in Wealthfolio does not yet include the deposit. Fructus does not change the balance; correct it in
  Wealthfolio.
- **not checked**: Wealthfolio did not return a latest valuation for the account.

A term whose account has been archived or deleted in Wealthfolio is listed under "Account not found (archived or
deleted)".

## Columns

On a wide screen, each account card holds a sortable table. On a narrow screen, each term is a card with the same
information.

| Column | Content |
|---|---|
| First column | The first custom field with **Column** ticked in Settings → Fields (Bank, by default), with the template's name under it; *Template* when no field is a column. |
| Further custom fields | The other fields with **Column** ticked. |
| Amount | What stays in to maturity: the principal with any top-ups, less any withdrawals ("incl. N top-ups · N withdrawals"); "renewed N×" when the term has been renewed. |
| Rate | The nominal rate; the APY as well when the rule compounds. |
| Due | The maturity date, the term length and start date, and the days left. |
| Earned | Interest accrued so far, net of tax; for a running term, also what withdrawing today would pay ("if broken"). |
| At maturity | Expected interest, net of tax. |
| Status | One of the statuses in the [deposit lifecycle](deposit-lifecycle.md#statuses), with the payment date when paid. |

Under each table, *Earned so far* and *At maturity* give the account's totals.

## Money in and out of a term

Some deposits accept more money during the term, and some let you take part of it out. Record each as a row of the
term's **money in and out**:

- **Money in** (a top-up) earns interest from the day you added it, at its own rate or the term's, and matures with the
  term. The bank's interest payments stay one payment each, so they still match the INTEREST activities you record.
- **Money out** (a withdrawal) is taken from the original amount and each top-up already in, in proportion. What
  stays in earns as before. The part taken out is paid what the term's early-withdrawal rule gives it for the time it
  was held, less any interest it was already paid; that interest is settled on the withdrawal's day, and can be below
  0 when the rule takes interest back.

Prerequisites: the term is running (money in also works before it starts), and the money is already recorded in
Wealthfolio (for example, a deposit to the cash account, or a withdrawal from it).

1. Open the term's money in and out: choose **›** at the start of its row, or **Add money** or **Take money out** in
   the term's menu (⋮), which also starts a new row of that kind. On a phone, choose **incl. N top-ups** (or
   **N withdrawals**) on the card, or the menu item. The rows open in a grid under the term, edited the way
   Wealthfolio's Activities page edits activities.
2. In the new row, set the **Type** (Money in or Money out), the day it happened (**On**, today to start with), the
   **Amount**, and for money in the **Rate %**: double-click a cell, or select it and start typing; Enter or Tab keeps
   the value. Leave the rate blank to use the term's. **Add row** adds another of the same type. To remove rows, tick
   them and choose **Delete**. A cell with a problem is marked, and the reason shows under the grid.
3. While you edit, the impact preview compares the term as saved with your changes: the interest at maturity now, with
   your changes, and the difference; and a chart of the interest earned over the term as it is (dashed) and with your
   changes (solid). Each withdrawal also shows the interest it settles on its day.
4. Choose **Save**, or **Discard** to go back to what is saved. Nothing is saved before this.

Expected result: the term's Amount is what stays in ("incl. 2 top-ups · 1 withdrawal"), and every figure, the
Liquidity view, the planner and the exports count it. *Earned* and *At maturity* include what each withdrawal settled.

![A term's money in and out opens under its row: a saved top-up of 5,000 USD, a new one being added, and the impact preview](../images/top-ups.png)

Money in and out must fall after the term's start and before its maturity, and a withdrawal must leave something in:
to take all of it out, close the term instead ([withdrawal and termination](withdrawal-and-termination.md)). When
the term's rules don't allow partial withdrawals, the grid says so but still records one: it happened, and it is
calculated by the early-withdrawal rule. Charges the bank took are not part of the row; record them in Wealthfolio
with the money.

At renewal, the next period starts from what stayed in, top-ups included and withdrawals taken out; the ended period
keeps them in the term's history. The specification defines the calculation of
[top-ups](../dsl/specification.md#514-top-ups) and [withdrawals](../dsl/specification.md#515-withdrawals).

Interest added to a deposit by compounding is not a top-up: the term's rules already calculate it.

## Edit a term

Prerequisite: the term exists.

1. Open the term's menu (⋮) and choose **Edit**.
2. Change any field: account, amount, rate, start, months, template or rules, custom fields.
3. Choose **Save**.

Expected result: all figures are recalculated from the new values. If the template is unchanged, the term keeps its
rule snapshot; if the template is changed, the term takes a snapshot of the new template's current rules. Interest
already recorded in Wealthfolio is not changed. Top-ups are kept; if a new start date or length leaves one outside the
term, Save is refused until you remove it.

Editing is also how a correction, a partial withdrawal or an early termination is represented: see the
[deposit lifecycle](deposit-lifecycle.md#3-early-withdrawal-and-termination).

## Delete a term

1. Open the term's menu (⋮) and choose **Delete**.
2. Confirm.

Expected result: the add-on's record of the term is removed. Wealthfolio's accounts and activities are not touched.
Deleting cannot be undone; a CSV export keeps a copy of the figures.

## Update a term's rules

When a term's template has a newer version than the term's rule snapshot, the term's menu shows **Update rules to
vN…**. The dialog lists the term's figures under the current and the newer version side by side, with changes in bold.
Choose **Update to vN** only if the contract follows the new version; choose **Keep vM** otherwise. See
[compatibility](../dsl/compatibility.md).
