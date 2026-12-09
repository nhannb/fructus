# Fructus

**Fructus Cash & Deposits** is an add-on for [Wealthfolio](https://wealthfolio.app). It records fixed-term deposits
on cash accounts and calculates their interest exactly. It does not connect to any bank.

![Fructus term deposits page with summary cards and a table of certificates of deposit](docs/images/terms.png)

## Features

- **Money in and out.** Record top-ups and partial withdrawals under each term, in a grid edited like Wealthfolio's
  Activities page, and see what they do to the term's interest before you save
  ([money in and out](docs/user-guide/term-deposits.md#money-in-and-out-of-a-term)).
- **Rules per country.** Templates for 20 products in 12 countries cover compounding, day count, tax withheld and
  early-withdrawal penalties; write your own in a JSON [rule language](docs/dsl/index.md).
- **Need money?** [Plans how to raise money](docs/user-guide/liquidity-and-planning.md#i-need-money-before-my-deposits-mature)
  by a date at the lowest cost, and [simulates breaking a term early](docs/user-guide/withdrawal-and-termination.md).
- **Liquidity.** Shows when your money becomes available and what comes back each month.
- **Exact interest.** Simple and compound interest with day-count conventions, tax and rounding, in exact decimal
  arithmetic. Shows accrued, expected and received interest, and matches the bank's INTEREST activities to expected
  payments.
- Renews deposits at maturity, puts maturities in [your calendar](docs/user-guide/fields-and-export.md#calendar-export),
  warns when deposits at one bank exceed the deposit-insurance limit, and exports terms and payments as CSV.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/top-ups.png" alt="A term's money in and out: a grid of top-ups under its row, with the interest at maturity before and after">
      <br><b>Money in and out</b>: top-ups and withdrawals under each term, with what they do to its interest.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/templates.png" alt="A Japanese super time deposit template: half-yearly compounding, 20.315% tax and its early-withdrawal schedule">
      <br><b>Rules per country</b>: compounding, tax and early-withdrawal penalties as the bank applies them.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/images/planner.png" alt="Need money? planner: the cheapest plan to raise 30,000 by a date, with what each step costs">
      <br><b>Need money?</b>: the cheapest way to raise cash by a date.
    </td>
    <td valign="top">
      <img src="docs/images/withdraw.png" alt="What if I withdraw early: the cash you get, the interest given up, and a chart of the drop on the withdrawal day">
      <br><b>What if I withdraw early</b>: what breaking a term costs, by its rules.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/images/liquidity-ladder.png" alt="When does your money become available: amounts free now, within weeks and months, and locked">
      <br><b>When your money is available</b>: free now, soon, or locked until maturity.
    </td>
    <td valign="top">
      <img src="docs/images/coming-in.png" alt="Coming in by month: principal and interest returned per month for the next 12 months">
      <br><b>Coming in by month</b>: principal and interest returned in the next 12 months.
    </td>
  </tr>
</table>

Fructus does not move money. It stores each deposit as add-on data. Interest counts in net worth only after an
INTEREST activity records it. Expected and accrued amounts are projections, not guarantees. Read the
[known limitations](docs/user-guide/overview.md#known-limitations) before use.

## Installation

Fructus requires Wealthfolio 3.13.0 or later and at least one cash account.

1. Download `fructus-wealthfolio-<version>.zip` from the [releases](https://github.com/nhannb/fructus/releases).
2. In Wealthfolio, select **Settings → Add-ons → Install from file**.
3. Select the zip file and approve the permissions.

Result: **Deposits** appears in the sidebar. To record a deposit, follow
[your first deposit](docs/getting-started/first-deposit.md).

## Documentation

Start with [How do I…?](docs/user-guide/how-do-i.md), which links common tasks to their steps. The
[documentation index](docs/index.md) lists every page. The [roadmap](ROADMAP.md) lists planned work.

## Report a problem

In the add-on, select **Report a problem** at the bottom of the page, then **Copy link**, and open the link in your
browser. It starts a [bug report](https://github.com/nhannb/fructus/issues/new?template=bug_report.yml) with the
add-on version and environment filled in. Do not include account names, balances, or bank names.

## Development

Development requires Node.js 22.18 or later.

```bash
npm install
npm run check      # type-check, test, build, and check documentation links
npm run preview    # run the add-on with a simulated Wealthfolio at http://localhost:5174
npm run bundle     # build the installable zip file
```

For details, read [development setup](docs/development/setup.md).

## Contributing and license

Contributions are welcome, especially interest rules for products in your country, with sources. Read the
[contributing guide](CONTRIBUTING.md) first. Fructus is released under the [MIT License](LICENSE).
