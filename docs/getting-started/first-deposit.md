# Your first deposit

This page records one fixed-term deposit from start to finish and explains what each figure means. It assumes the
add-on is installed ([installation](installation.md)).

## Prerequisites

- A Wealthfolio **cash** account in the deposit's currency, whose balance includes the deposit. In Wealthfolio, record
  the money as you normally would, for example as a deposit activity on that account.
- The contract's details: the amount, the yearly rate, the start date and the term in months.

The example below uses a deposit of 100,000,000 VND at 5.5 % a year for 12 months from 1 June 2026, interest paid at
maturity.

## Steps

1. Open **Deposits** in Wealthfolio's sidebar.
2. On a first visit, a card says which country's templates the list starts with. Choose **Keep**, or **Change** to pick
   other countries in Settings → Templates.
3. Choose **Add term**. The wizard has three steps.
4. **Step 1, Choose a product.** Select the template that matches the product, here *Term deposit, interest at
   maturity* (Vietnam). Choose **What it does** under a template to read its rules. If no template matches, select *Rules of its
   own* and fill in the rules. Choose **Next**.
5. **Step 2, Deposit details.** Fill in:
   - **Account it sits on**: the cash account; it sets the currency;
   - **Amount**: `100,000,000`;
   - **Rate, % a year**: `5.5`;
   - **Start**: 2026-06-01;
   - **Term, months**: `12`, or one of the template's usual terms;
   - custom fields such as **Bank**.

   A line under the form shows the maturity date and the interest at maturity as you type. Choose **Next**.
6. **Step 3, Review and save.** Compare the summary with the contract: amount, rate (and APY when interest
   compounds), term and dates, interest at maturity, tax withheld, and the total at maturity. Choose **Add term**.

## Expected result

The term appears in a table under its account:

| Column | Value on 5 December 2026 | Meaning |
|---|---|---|
| Amount | ₫100,000,000 | The principal. |
| Rate | 5.5% | The nominal rate. |
| Due | 2027-06-01 · 178 days left | The maturity date. |
| Earned | ₫2,817,808 · if broken: ₫51,233 | Interest accrued in 187 days; what withdrawing today would pay under the template's demand rate of 0.1 %. |
| At maturity | ₫5,500,000 | Expected interest for the whole term. |
| Status | Running | |

Earned and At maturity are projections calculated from the template's rule. The bank's actual payment is recorded in
Wealthfolio when it arrives.

## When the deposit matures

On 1 June 2027 the status becomes *Due: waiting for interest*. Record the bank's interest in Wealthfolio as an
**Interest** activity on the same account; the add-on matches it and shows *Paid*. Then choose **Renew…** to roll the
deposit over, or close it. The [deposit lifecycle](../user-guide/deposit-lifecycle.md) explains every option.
