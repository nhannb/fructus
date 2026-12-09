# Liquidity and planning

This page answers three questions: where to find money before your deposits mature, when your money becomes
available, and whether your deposits keep up with inflation. All of it is in the **Liquidity** view.
[Liquidity](../concepts/liquidity.md) defines the classes, the ladder, the timing notes and the planner's method.

To open the view, choose **Liquidity** above the term list, or **Need money?** in the page header. When terms are in
more than one currency, a currency selector appears; every figure in the view is for the selected currency.

## I need money before my deposits mature

Use the **Need money?** planner. It finds the plan that costs you the least: cash first, then terms that have matured
or mature in time, then the terms cheapest to break. It opens in a panel at the side of the page, and it is a
simulation: nothing is withdrawn or recorded.

Prerequisite: at least one term in the selected currency.

1. Choose **Need money?** in the page header, or **Need more? Plan a withdrawal** under *Available* in the classes
   card.
2. Enter the **Amount** you need, in the selected currency.
3. Set **Needed by**, or choose **Today**, **In 7 days** or **In 30 days**.

Expected result: the best plan. It is titled *Without breaking anything* when free money is enough, or *Lowest cost*
otherwise.

![The Need money? planner: a plan for 30,000 USD from cash, two matured terms, and one term broken early](../images/planner.png)

The plan's header shows what the plan costs: the interest given up, and the charges when there are any. Each step
shows:

- its source: cash on an account, a matured term, a term that matures in time, or an early withdrawal;
- what you get from it, after interest given up and charges; for an early withdrawal, the principal withdrawn too;
- for an early withdrawal, the interest it gives up, and the charges when there are any;
- the day the money arrives, when that is after today.

When the plan breaks deposits early, **What breaking early does to each deposit** shows one bar per deposit: its
interest at maturity after tax, split into the interest you keep and the interest you give up, with the charges on top.

**Other ways** shows up to three alternatives. The notes say what was left out and why, for example terms in another
currency, or a term that matures a few days after you need the money. When every usable source together is not enough,
the plan states the shortfall.

To change a plan:

- **Keep terms untouched in this plan** leaves out the terms you select. The selection is not saved.
- A **cash reserve** per account (Settings → General → *Need money?*) keeps that much cash out of every plan. It does
  not change the account balance or the Liquidity totals.

The plan follows the rules recorded for each term, which can differ from the bank's actual terms. Check with the bank
before you withdraw a deposit early. To look at one term in detail, use
[What if I break this term…](withdrawal-and-termination.md#simulate-breaking-a-term).

## How much of my money can I use now?

The classes card splits your money three ways:

| Class | Meaning |
|---|---|
| **Available** | Can be taken out now at no cost: cash outside terms, and matured terms. |
| **Restricted** | Can be taken out at a cost (interest given up or charges), or after notice. |
| **Locked** | Cannot be taken out before maturity. |

![The classes card: 22,000 USD available, 95,000 USD restricted, nothing locked](../images/liquidity-classes.png)

Under the bar, the card shows the expected interest, the interest accrued so far, the interest received, the
average rate, and the yield after tax, compared with inflation when you set a rate (next section). Cash on an account outside its terms (the account's balance minus its terms' principal) counts as
available.

If the principal of an account's terms is more than its latest Wealthfolio balance, Fructus warns you and leaves that
account's terms out of the planner until you reconcile the amounts. An account with no valuation is shown as not
checked, not as a zero balance.

## When does my money become available?

**When does your money become available?** groups principal by how soon it is free of cost: the maturity ladder.

![The maturity ladder: principal by how soon it becomes available](../images/liquidity-ladder.png)

**Deposit maturity timeline** draws each running term as a bar from its start to its maturity. The lighter part has
already run, and a dashed line marks today.

![The deposit maturity timeline: four terms as bars from start to maturity, with today marked](../images/maturity-timeline.png)

**Timing** lists notes about maturities that fall close together, and about locked money. They are information, not
advice.

## What comes in each month?

**Coming in by month** shows the principal returned at maturity and the interest paid after tax, per month, for the
next 3, 6, 12 or 24 months. The list under the chart names each term.

![Coming in by month: principal and interest per month for the next 12 months](../images/coming-in.png)

To be reminded of each date in your own calendar, export the
[calendar file](fields-and-export.md#calendar-export).

## Do my deposits keep up with inflation?

The classes card compares the average yield after tax with the inflation rate you assume. Inflation is a benchmark
for the yield, not a figure of its own, so it is one item under the bar.

1. Choose **Compare with inflation** on the classes card, or open Settings → General → *Inflation*.
2. Enter the yearly inflation rate you assume, in %.
3. Select **Save**.

Expected result: the card shows *Yield after tax 4.76% · vs your 3% inflation +1.71% a year*. What is left after
inflation is green when the yield keeps ahead of inflation, and red when it does not. To change the rate, choose
*vs your 3% inflation*.

![The classes card with the yield after tax compared with 3% inflation: 1.71% a year left](../images/inflation.png)

The yield is the average over the currency's terms, weighted by principal, with compounding and tax counted. What is
left is (1 + yield) ÷ (1 + inflation) − 1. Fructus never looks inflation up: the rate is yours.
