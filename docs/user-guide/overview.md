# User guide overview

This page describes what the Fructus Cash & Deposits add-on shows, where each function is, and what the add-on does
not do. It assumes the add-on is installed ([installation](../getting-started/installation.md)). Terms are defined in
the [terminology](../concepts/terminology.md).

## What the add-on is for

A Wealthfolio cash account knows its balance, but not the contracts behind it. When part of the balance is in
fixed-term deposits, the account does not show when each deposit matures, how much interest it will pay, whether the
bank has paid it, or what breaking a deposit early would cost. Fructus records those contracts ("terms") on the cash
accounts and calculates their interest from each deposit's rules.

To find the steps for a task, start with [How do I…?](how-do-i.md).

## Where things are

The add-on adds **Deposits** to Wealthfolio's sidebar. The page, *Term deposits*, has:

| Element | Purpose | Guide |
|---|---|---|
| Summary cards | Principal in terms, interest earned so far and at maturity (net of tax), per currency; the next maturity | [Interest and returns](interest-and-returns.md) |
| **Terms** view | One table per cash account; on a narrow screen, one card per term | [Term deposits](term-deposits.md) |
| **Liquidity** view | When money becomes available, the maturity timeline, money coming in by month, yield against inflation, and the **Need money?** planner | [Liquidity and planning](liquidity-and-planning.md) |
| **Need money?** | Opens the planner in a side panel over the Liquidity view | [Liquidity and planning](liquidity-and-planning.md#i-need-money-before-my-deposits-mature) |
| **Settings** | General options, templates (interest rules), custom fields | [Configuration](../getting-started/configuration.md) |
| **Export** | Terms or payments as CSV; maturities and payments as a calendar file | [Custom fields and export](fields-and-export.md) |
| **Add term** | The three-step wizard for a new deposit | [Your first deposit](../getting-started/first-deposit.md) |
| A term's menu (⋮) | Renew or close, record interest, simulate early withdrawal, update rules, edit, delete | [Deposit lifecycle](deposit-lifecycle.md) |

Warnings appear above the list: an account whose terms add up to more than its balance, deposits at one bank above
the deposit-insurance limit for their currency, and payments past due with no interest recorded.

## Report a problem

Select **Report a problem** at the bottom of the page. It is also shown next to a load error. The dialog shows the
details that go with a report: the add-on version, the environment, the number of terms, the built-in templates in
use, and the error message if there is one. The details hold no amounts, accounts or bank names.

1. Read the details.
2. Select **Copy link**. If the text is only selected, press ⌘C or Ctrl+C.
3. Paste the link into your browser. A new bug report opens on GitHub with the details filled in.
4. Describe the problem with made-up figures, and submit it.

Result: the report is public on GitHub. Wealthfolio does not let add-ons open links, so the add-on cannot open the
report for you. **Copy details** copies the details alone, for a report you start another way.

## Principles

- **Local-first.** All data stays in Wealthfolio's database, in the add-on's own storage. The add-on makes no network
  request and needs no account or hosted service.
- **Manual entry first.** The user enters each deposit. The add-on reads the bank's interest from Wealthfolio, however
  it got there.
- **No bank connection and no credentials.** The add-on never asks for, stores or sends banking credentials.
- **Projections are labelled as projections.** Expected and accrued interest are estimates from the rules entered.
  Only an INTEREST activity in Wealthfolio records interest received.
- **Read-only by default.** The add-on changes nothing in Wealthfolio unless the user enables **Offer to record
  interest** and presses **Record** for a due payment.

## Known limitations

The following are not supported in the current version. Each is described where it matters.

| Limitation | Consequence |
|---|---|
| Savings accounts are not modelled. | Interest on a cash account's own balance is not calculated; only fixed-term deposits are. |
| Rates cannot change during a term. | A variable-rate or stepped-rate product cannot be represented. |
| No additional contributions. | A top-up must be recorded as a separate term. |
| Early withdrawal is simulated, not recorded. | Ending a term early or withdrawing part of it is represented by editing or deleting the term ([lifecycle](deposit-lifecycle.md#3-early-withdrawal-and-termination)). |
| No portfolio growth or performance history. | The add-on shows current and projected figures, not a history of returns over time. |
| Built-in templates round each payment to whole currency units. | For currencies with cents, a projection can differ from the bank's payment by less than one unit. Set *Each payment rounded to* → *Cents* in your own template ([templates](templates-and-rules.md)). |
| Built-in templates are `community` rules. | They describe typical products from public descriptions, not one bank's terms, and cite no sources. Check them against your contract. |
| Recording interest and importing it both create activities. | If interest reaches Wealthfolio by import or sync, leave **Offer to record interest** off, or the same interest is counted twice. |
| Amounts in different currencies are never added. | Totals are shown per currency. There is no total in the base currency. |
| English only. | The add-on's text is not translated. |
| Tax is one fixed percentage per rule. | Personal allowances, thresholds and refunds are not modelled. |
