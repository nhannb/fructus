# Installation

This page explains how to install the Fructus Cash & Deposits add-on in Wealthfolio, which permissions it asks for,
and how to update or remove it.

## Requirements

- Wealthfolio 3.13.0 or later, desktop or self-hosted. The add-on declares this minimum in its manifest
  (`minWealthfolioVersion`).
- At least one Wealthfolio account of type **Cash**. Terms are recorded on cash accounts.

No internet connection, account or bank access is needed.

## Get the add-on package

The add-on is distributed as a zip file named `fructus-wealthfolio-<version>.zip`, containing `manifest.json`,
`dist/addon.js`, `README.md` and `LICENSE`.

- **From a release.** Download the zip from the project's [releases page](https://github.com/nhannb/fructus/releases),
  when a release of the version you want is published there.
- **From source.** Build it as described in [development setup](../development/setup.md#build-the-add-on-package):
  `npm run bundle` writes `packages/wealthfolio/dist/fructus-wealthfolio-<version>.zip`.

## Install

1. In Wealthfolio, open **Settings → Add-ons**.
2. Choose **Install from file** and select the zip file.
3. Review the permissions (below) and approve them.

Expected result: **Deposits** appears in Wealthfolio's sidebar. Opening it shows the *Term deposits* page and, on the
first visit, a card naming the country whose templates the list starts with.

## Permissions

The add-on asks for these Wealthfolio permissions, and uses no others. Each is declared with its purpose in
`packages/wealthfolio/manifest.json`.

| Category | Functions | Why |
|---|---|---|
| Accounts | `getAll` | List the cash accounts on which terms are recorded. |
| Portfolio | `getLatestValuations` | Read each account's balance, to check that its terms fit in it and to count cash outside terms. |
| Activities | `search`, `create` | Read INTEREST activities to match the bank's payments to terms. `create` is used only when **Offer to record interest** is on and the user presses **Record** for a due payment. |
| Settings | `get` | Read the base currency once, to suggest templates for the user's country on the first visit. |
| Files | `openSaveDialog` | Save a CSV export, or the user's templates exported as a rule pack, where the user chooses. |

Wealthfolio also gives every add-on its own storage, where Fructus keeps its terms, settings and posting log. The
add-on has no permission to update or delete activities, or to change accounts.

## Update

Install the newer zip in the same way. The add-on keeps the same identifier (`term-deposits`), so Wealthfolio replaces
the code and keeps the add-on's storage: terms, settings and the posting log carry over. When the stored data comes
from an older version, the add-on upgrades it on first load and saves it back once (see
[persistence](../architecture/persistence.md#upgrades)).

## Remove

Remove the add-on in **Settings → Add-ons**. Wealthfolio deletes the add-on's storage with it: all terms, settings and
own templates are lost. INTEREST activities, including those the add-on recorded, stay in Wealthfolio. Export the
terms to CSV and your templates as a rule pack first to keep a copy.
