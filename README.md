# Fructus

**Fructus Cash & Deposits** is an add-on for [Wealthfolio](https://wealthfolio.app) that records fixed-term deposits
on Wealthfolio cash accounts and calculates their interest exactly. *Fructus* is Latin for "fruit"; in law, the
"civil fruits" of money are its interest.

## The problem

Wealthfolio tracks the balance of a cash account, but not the contracts behind that balance. When savings are held in
fixed-term deposits, the account alone does not show when each deposit matures, how much interest it will pay after
tax, whether the bank has paid that interest, how much money could be used today, or what withdrawing a deposit early
would cost. People who hold several deposits, often at several banks and in more than one currency, track these
figures in spreadsheets.

Fructus records each deposit's contract and calculates those figures from the deposit's interest rules, inside
Wealthfolio and without a bank connection.

## Who it is for

Fructus is for Wealthfolio users who hold fixed-term deposits (also called term deposits, time deposits, fixed
deposits or certificates of deposit) and want their interest, maturities and liquidity next to the rest of their
portfolio. It assumes no knowledge of interest calculation: built-in templates describe common products in 12
countries.

## Relationship with Wealthfolio

Wealthfolio owns the money: accounts, balances and transactions (*activities*). Fructus owns only the description of
each deposit contract, which it keeps in Wealthfolio's per-add-on storage. A deposit recorded in Fructus is not a
transaction: it moves no money and changes no balance. Interest counts in Wealthfolio's net worth only when an
INTEREST activity records it. Fructus reads those activities and matches them to the payments it expected. It can
create an INTEREST activity for a due payment, but only when the user turns that option on and asks for each payment.

## Key terms

| Term | Meaning in Fructus |
|---|---|
| Savings account | An account without a maturity date. Fructus does **not** calculate interest for savings accounts; it records fixed-term deposits held on Wealthfolio cash accounts. |
| Fixed-term deposit | Money placed with a bank for a fixed number of months at an agreed rate. The add-on calls one recorded deposit a *term*. |
| Principal | The amount placed in the deposit. |
| Expected interest | The interest the contract pays if the deposit runs to maturity, calculated from its rule. |
| Accrued interest | The part of the expected interest earned up to today, paid out or not. |
| Received interest | Interest the bank actually paid, recorded in Wealthfolio as an INTEREST activity. |
| Maturity value | Principal plus expected interest after tax. |
| Early withdrawal | Taking money out before the maturity date, usually for less interest and sometimes a charge. |
| Renewal | Continuing a deposit for a new period from its maturity date, with or without the interest of the period that ended. |

Expected interest, accrued interest, maturity value and early-withdrawal figures are **projections**: estimates
calculated from the rules and terms entered. They are not a guarantee of the amount a bank pays. Only received
interest is a recorded fact. The [terminology](docs/concepts/terminology.md) defines every term precisely.

## What it does

- Records fixed-term deposits on cash accounts, in any currency, with custom fields such as the bank.
- Calculates simple or compound interest (daily, monthly, quarterly, semiannual or annual compounding) on Actual/365,
  Actual/360 or 30/360, paid at maturity or periodically, with tax withheld and explicit rounding, in exact decimal
  arithmetic.
- Shows accrued, expected and received interest per term and per currency; matches the bank's INTEREST activities to
  expected payments and flags late payments.
- Handles maturity: renew with interest, renew the principal only, or close.
- Simulates early withdrawal, full or partial, under the contract's access rules and charges.
- Shows liquidity: money available now, restricted or locked; a maturity ladder and timeline; money coming in by
  month; yield after tax and after an inflation rate you enter; and a planner for raising an amount by a date at the
  lowest cost.
- Describes interest rules in a declarative JSON [rule language](docs/dsl/index.md), with built-in templates for 20
  products in 12 countries, your own templates, and import and export of rule packs. A deposit keeps the rule version
  it was created with.
- Warns when deposits at one bank exceed the deposit-insurance limit for their currency (editable in Settings).
- Exports terms and payments as CSV.

## Limitations and assumptions

- Only fixed-term deposits are modelled: no savings-account interest, no variable rates, no additional contributions.
- Early withdrawals are simulated, not recorded; closing a term moves it to the Archive.
- Built-in templates describe typical products from public sources; they are not checked against any bank's terms, and round each
  payment to whole currency units.
- Amounts in different currencies are never added together; there is no conversion to the base currency.
- There is no bank synchronisation, no bank integration, no hosted service and no performance history.

The [user guide](docs/user-guide/overview.md#known-limitations) lists every limitation and its consequence.

## Installation

Requirements: Wealthfolio 3.13.0 or later (desktop or self-hosted) and at least one cash account.

1. Get `fructus-wealthfolio-<version>.zip` from the [releases](https://github.com/nhannb/fructus/releases), or build it
   with `npm run bundle` (see [development setup](docs/development/setup.md)).
2. In Wealthfolio, open **Settings → Add-ons → Install from file**, choose the zip, and approve the permissions.

Expected result: **Deposits** appears in the sidebar. [Installation](docs/getting-started/installation.md) explains
each permission, updates and removal.

## Getting started

1. Record the deposit's money in a Wealthfolio cash account as you normally would.
2. Open **Deposits** and choose **Add term**.
3. Choose the product's template, enter the account, amount, rate, start date and term in months, and confirm.
4. Read *Earned* (accrued interest) and *At maturity* (expected interest) in the table.
5. When the bank pays, record the interest in Wealthfolio as an **Interest** activity on the same account. The term
   then shows as *Paid*, and **Renew…** offers the next step.

[Your first deposit](docs/getting-started/first-deposit.md) walks through a complete example.

## Documentation

| Audience | Start here |
|---|---|
| Users | [Getting started](docs/getting-started/installation.md), [user guide](docs/user-guide/overview.md), [deposit lifecycle](docs/user-guide/deposit-lifecycle.md) |
| Developers | [Architecture](docs/architecture/overview.md), [calculation engine](docs/architecture/calculation-engine.md), [development setup](docs/development/setup.md) |
| Rule authors | [Rule language](docs/dsl/index.md), [specification](docs/dsl/specification.md), [vocabulary](docs/dsl/vocabulary.md) |
| Contributors | [Contributing guide](CONTRIBUTING.md) |

The [documentation index](docs/index.md) lists every page.

## Development

Requires Node.js 22.18 or later.

```bash
npm install
npm run check      # type-check, tests, playground build, documentation links
npm run preview    # the add-on with a simulated Wealthfolio, http://localhost:5174
npm run playground # try rules and deposits in a browser, http://localhost:5175
npm run bundle     # packages/wealthfolio/dist/fructus-wealthfolio-<version>.zip
```

The repository is an npm workspace: `packages/engine` (the interest engine and rule language), `packages/wealthfolio`
(the add-on) and `apps/playground`. See [project structure](docs/development/project-structure.md) and
[testing](docs/development/testing.md).

## Contributing and license

Contributions are welcome, in particular interest rules for products in your country, with sources. Read the
[contributing guide](CONTRIBUTING.md) first. Fructus is released under the [MIT License](LICENSE).
