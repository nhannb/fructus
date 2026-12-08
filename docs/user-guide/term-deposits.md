# Term deposits

This page explains how terms are listed, what each column means, and how to add money to a term, edit it or delete
it. Creating a term is described in [your first deposit](../getting-started/first-deposit.md); renewing, closing and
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
| Amount | The principal, with any top-ups ("incl. N top-ups"); "renewed N×" when the term has been renewed. |
| Rate | The nominal rate; the APY as well when the rule compounds. |
| Due | The maturity date, the term length and start date, and the days left. |
| Earned | Interest accrued so far, net of tax; for a running term, also what withdrawing today would pay ("if broken"). |
| At maturity | Expected interest, net of tax. |
| Status | One of the statuses in the [deposit lifecycle](deposit-lifecycle.md#statuses), with the payment date when paid. |

Under each table, *Earned so far* and *At maturity* give the account's totals.

## Add money to a term (top-ups)

Some deposits accept more money during the term. Record each amount you add as a **top-up**. A top-up earns interest
from the day you added it, at its own rate or the term's, and matures with the term. The bank's interest payments stay
one payment each, so they still match the INTEREST activities you record.

Prerequisites: the term has not matured, and the money is already recorded in Wealthfolio (for example, a deposit to
the cash account).

1. Open the term's menu (⋮) and choose **Add money…** (or **Top-ups (N)…** when the term has some).
2. Enter the **Amount**, the day it was **Added on**, and the **Rate %**. Leave the rate blank to use the term's.
   The impact preview shows the effect at once: the interest at maturity now, with this top-up, and the extra
   interest; and a chart of the interest earned over the term as it is (dashed) and with the top-up (solid).
3. Choose **Add top-up**. Repeat for each amount; **Remove** takes one out again. The preview then compares the term
   as saved with all your changes.
4. Choose **Save**. Nothing is saved before this.

Expected result: the term's Amount includes the top-ups, and every figure, the Liquidity view, the planner and the
exports count them.

![The Top-ups dialog: one top-up of 5,000 USD, a form to add another, and the figures before and after](../images/top-ups.png)

A top-up must fall after the term's start and before its maturity. At renewal, the next period starts from the whole
principal, top-ups included; the ended period keeps its top-ups in the term's history. The
[specification](../dsl/specification.md#514-top-ups) defines the calculation.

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
