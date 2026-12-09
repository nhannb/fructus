# Fructus

**Fructus Cash & Deposits** is an add-on for [Wealthfolio](https://wealthfolio.app). It records fixed-term deposits
on cash accounts and calculates their interest exactly. It does not connect to any bank.

![Fructus term deposits page with summary cards and a table of certificates of deposit](docs/images/terms.png)

## Features

- Calculates simple and compound interest with common day-count conventions, tax, and rounding, in exact decimal
  arithmetic.
- Shows accrued, expected, and received interest, and matches the bank's INTEREST activities to expected payments.
- Records [money added to or taken out of a term](docs/user-guide/term-deposits.md#money-in-and-out-of-a-term), renews deposits
  at maturity, and [simulates early withdrawals](docs/user-guide/withdrawal-and-termination.md).
- [Plans how to raise money](docs/user-guide/liquidity-and-planning.md#i-need-money-before-my-deposits-mature) by a
  date at the lowest cost, and shows when your money becomes available.
- Puts maturities in [your calendar](docs/user-guide/fields-and-export.md#calendar-export), with a reminder before
  each.
- Includes templates for 20 products in 12 countries, written in a JavaScript Object Notation (JSON)
  [rule language](docs/dsl/index.md).
- Warns when deposits at one bank exceed the deposit-insurance limit.
- Exports terms and payments as comma-separated values (CSV).

![Deposit maturity timeline: each deposit as a bar from start to maturity, with today marked](docs/images/maturity-timeline.png)

![Coming in by month: principal and interest returned per month for the next 12 months](docs/images/coming-in.png)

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
