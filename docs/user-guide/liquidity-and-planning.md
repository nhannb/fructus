# Liquidity and planning

This page describes the **Liquidity** view. [Liquidity](../concepts/liquidity.md) defines the classes, the ladder, the
timing notes and the planner's method.

## Open the view

Choose **Liquidity** above the term list, or **Need money?** in the page header. When terms are in more than one
currency, a currency selector appears; every figure in the view is for the selected currency.

## Sections

| Section | Content |
|---|---|
| **Need money?** | The emergency withdrawal planner (below). |
| Classes | The amount available, restricted and locked, with percentages and a bar; expected interest, interest accrued so far, interest received, and the average rate. |
| **Against inflation** | The average yield after tax. After an inflation rate is set for the currency (Settings → General), the yield after inflation and whether it keeps ahead of inflation. |
| **When does your money become available?** | The maturity ladder: principal by how soon it is free of cost. |
| **Deposit maturity timeline** | Each running term as a bar from its start to its maturity on one month axis; the part already run is lighter; a line marks today. |
| **Coming in by month** | Principal returned at maturity and interest paid after tax, per month, for the next 3, 6, 12 or 24 months, as a chart and a list. |
| **Timing** | Notes about concentration of maturities and locked money. Information, not advice. |

Cash on an account outside its terms (the account's balance minus its terms' principal) counts as available.
If term principal exceeds the latest Wealthfolio balance, Fructus warns and excludes that account's terms from the
planner until you reconcile the amount. A missing account valuation is shown as unchecked, not as a zero balance.

## Need money?

The planner proposes where to take an amount from by a date, at the lowest cost. It is a simulation: nothing is
withdrawn or recorded.

Prerequisite: at least one term in the selected currency.

1. Enter the **Amount** needed, in the selected currency.
2. Set **Needed by**, or choose **Today**, **In 7 days** or **In 30 days**.

Expected result: the best plan, titled *Without breaking anything* when free money suffices, or *Lowest cost*
otherwise. Each step shows its source (cash, a matured term, a term that matures in time, or an early withdrawal),
the net proceeds and when they are available. For early withdrawals it also shows the principal withdrawn, interest
forfeited and charges. **Other ways** shows up to three alternatives. Notes list what was left out and why. When even
every usable source is not enough, the plan states the shortfall.

Per-account cash reserves are set in Settings → General. They are kept out of the planner's available cash, but do
not change the account balance or the Liquidity totals.
Use **Keep terms untouched in this plan** to exclude selected terms from the current scenario; that selection is not
saved.

The plan follows the rules recorded for each term, which may differ from the bank's actual terms. Check with the bank
before withdrawing a deposit early.
