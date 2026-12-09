# Fructus Cash & Deposits

A [Wealthfolio](https://wealthfolio.app) add-on that records fixed-term deposits (term deposits, time deposits,
fixed deposits, certificates of deposit) on Wealthfolio cash accounts and calculates their interest: expected and
accrued interest, maturity dates and renewals, matching of the bank's INTEREST activities, liquidity, early-withdrawal
costs, custom fields and CSV export.

Interest figures are projections calculated from the rules entered for each deposit. They are estimates, not a
guarantee of what a bank pays. The add-on works locally inside Wealthfolio: it makes no network request, connects to
no bank, and never asks for credentials. It changes nothing in Wealthfolio unless you enable **Offer to record
interest** and press **Record** for a due payment.

## Install

Requires Wealthfolio 3.13.0 or later. In Wealthfolio, open **Settings → Add-ons → Install from file**, choose
`wealthfolio-fructus-addon-<version>.zip`, and approve the permissions. Then open **Deposits** in the sidebar.

## Documentation

The full documentation is in the project repository: <https://github.com/nhannb/wealthfolio-fructus-addon>.

- [Installation and permissions](../../docs/getting-started/installation.md)
- [Your first deposit](../../docs/getting-started/first-deposit.md)
- [User guide](../../docs/user-guide/overview.md), including [known limitations](../../docs/user-guide/overview.md#known-limitations)
- [Deposit lifecycle](../../docs/user-guide/deposit-lifecycle.md)

## License

MIT. See `LICENSE`.
