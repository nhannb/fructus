# Maturity and renewal

This page gives the procedures for a term that has reached its maturity date. The
[deposit lifecycle](deposit-lifecycle.md#2-renewal-scenarios) explains each scenario and which one matches what the
bank does.

## Prerequisites

- The term's status is `waiting`, `late` or `paid` (the maturity date has been reached).
- Preferably, the bank's interest for the final payment is recorded in Wealthfolio as an INTEREST activity on the
  term's account, so that the term shows as paid and a renewal with interest uses the amount actually received.

## Renew the term

1. Choose **Renew…** on the term's row, or **Renew or close…** in its menu (⋮). The dialog states the interest the
   bank paid, or, when none is recorded, the expected interest.
2. Enter the **New rate %** and **Months** of the new period. Both default to the current values.
3. Choose one action:
   - **Renew with paid interest** (or **Renew with expected interest**, when no payment is matched): the new
     principal is the old principal plus the final payment's interest;
   - **Renew principal**: the new principal is the old principal.

   The old principal includes the period's [top-ups, less its withdrawals](term-deposits.md#money-in-and-out-of-a-term).

Expected result: the term starts its new period on the old maturity date, with status `running` (or due again, if the
new period has already ended). The Amount column shows "renewed N×". The ended period is kept in the term's history.
The term keeps its rule snapshot.

## Close and archive the term

1. Choose **Renew or close…** in the term's menu (⋮).
2. Choose **Close the term**.

Expected result: the term leaves active calculations and is kept in **Archive**, with its close date, final actual or
estimated interest, renewal-period details and rule snapshots. Wealthfolio's activities and balances are unchanged.
Use **Reopen** in Archive to restore it to the active list, or **Delete permanently** to remove the add-on record and
its history.

The **Archive** view groups closed terms by the year they closed, newest first. Each term lists every period it ran,
with its principal and interest, the closed period last, and the rules wherever they changed.

![A closed term in the Archive: two periods, each with its principal and interest, and the total interest](../images/archive.png)

## Open a new deposit after maturity

When the bank pays out and the money goes into a different product, close the term and use **Add term** for the new
deposit. The new term is independent of the old one and takes the current version of its template's rules; the closed
term remains in Archive.
