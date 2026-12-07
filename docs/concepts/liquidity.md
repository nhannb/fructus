# Liquidity

This page defines how Fructus decides when money in deposits can be used, and how it summarises that across deposits.
The figures come from `packages/engine/src/liquidity.ts`; the add-on shows them in its **Liquidity** view (see the
[user guide](../user-guide/liquidity-and-planning.md)).

## Liquidity classes

On a given day, the principal of each term, and the cash outside terms, is in exactly one class:

| Class | Condition | Meaning |
|---|---|---|
| **Available** | The term has matured; or an early withdrawal today is allowed, costs nothing (no interest forfeited, no charges) and needs no notice. Cash outside terms is always available. | The money can be used now without cost. |
| **Locked** | An early withdrawal today is not allowed: the contract forbids it (`access.early` is `not-allowed`), or the minimum holding period has not passed. | The money cannot be used before its maturity date under the recorded contract. |
| **Restricted** | Any other running or upcoming term: a withdrawal is allowed but forfeits interest, incurs a charge, or needs notice. | The money can be used, at a cost or after a delay. |

Each item also records the date on which its principal becomes available without cost (*free on*): today for
available money, the maturity date otherwise.

**Cash outside terms** is the account's balance in Wealthfolio minus the principal of the terms recorded on that
account, when the result is above 0. Fructus assumes that the terms on a cash account are part of that account's
balance. When the terms add up to more than the latest known balance, the account shows a warning, no cash outside
terms is counted, and the account's terms are excluded from the emergency planner until the discrepancy is reconciled.
If Wealthfolio has no valuation for an account, coverage is shown as unchecked rather than treating its balance as 0.

## Totals and the maturity ladder

All totals are per currency. Amounts in different currencies are never added.

- **Overview:** for one currency, the total and the amount in each class.
- **Maturity ladder:** for one currency, principal grouped by the number of days until it is free: now (0 days),
  1–30 days, 31–90 days, 91–180 days, 181–365 days, and more than 365 days. Restricted money is placed at its maturity
  date, because withdrawing it sooner costs something.

## Timing notes

The engine produces short notes about timing, per currency. They are information, not advice:

| Note | Condition |
|---|---|
| Concentration | At least two terms that are not available now, holding at least 60 % of the money that is not available now, become free within the same 30-day window. |
| Mostly locked | At least 75 % of the currency's total is locked. |
| Below target | The money available now is below a target amount. The engine supports this note; the add-on does not yet let the user set a target, so it never appears there. |

## Yield after tax and after inflation

For each currency, the engine computes a principal-weighted average:

- **average nominal rate** = Σ(principal × rate) / Σ principal;
- **average yield after tax** = Σ(principal × APY × (100 − tax %) / 100) / Σ principal, where the APY counts
  compounding.

When the user enters an inflation rate for the currency, the add-on shows the **real yield** (Fisher equation):

> real yield = (1 + yield after tax) / (1 + inflation) − 1

Example: a yield after tax of 5 % and inflation of 3 % give (1.05 / 1.03) − 1 = 1.94 % a year. Fructus never looks up
an inflation rate; the user's figure is stored in the add-on's settings.

## Emergency withdrawal planner

The planner answers "I need amount *X* in currency *C* by date *D*: where should it come from?" It records and moves
nothing. Its order of preference is:

1. money that costs nothing, soonest first: cash outside terms after per-account reserves, matured terms, and terms that mature by *D*;
2. if that is not enough, early withdrawals from running terms, choosing the combination (of up to 4 terms among the
   14 cheapest) that loses the least: interest forfeited plus charges, then the loss against holding to maturity. One
   term in the combination MAY be withdrawn partly, when its contract allows partial withdrawals.

The amount covered by a plan is the net cash available from its steps, not the principal withdrawn. Early-withdrawal
steps account for interest paid and charges that reduce proceeds. The plan shows principal withdrawn, net proceeds,
when proceeds are available, interest forfeited and charges separately. Users can also protect individual terms from
one scenario; that choice is not saved.

The planner leaves out terms in other currencies, terms on accounts where recorded principal exceeds the latest known
balance, locked terms, terms whose notice period ends after *D*, and terms that have not started. It reports the
currency, locked-term and notice exclusions in its notes; terms not yet started are left out without a note. An
over-covered account is called out above the planner. It also notes a term that matures within 30 days after *D*
(waiting would cost nothing). It returns the best plan and up to three alternatives (fewest withdrawals, one term only,
next cheapest). A plan's figures come from the withdrawal simulation defined in the
[specification](../dsl/specification.md#510-access-and-early-withdrawal-charges).

The planner's recommendation follows only the rules recorded for each term. It is not financial advice; a bank's
actual early-withdrawal terms can differ.
