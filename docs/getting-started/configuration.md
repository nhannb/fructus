# Configuration

This page lists every setting of the add-on. Open **Settings** in the page header. Changes apply only after
**Save**. Settings are stored in the add-on's storage (key `settings`).

## General

General has six sections.

| Section | Setting | Default | Effect |
|---|---|---|---|
| New terms | Template for new terms | Generic (simple fixed-term interest) | The template preselected in **Add term**. |
| Interest payments | A payment is late after | 7 days | Days after a payment date before an unmatched payment counts as late and is flagged. |
| Interest payments | Offer to record interest | Off | When on, a due payment without a matching INTEREST activity gets **Record interest** in the term's menu. Leave it off when interest reaches Wealthfolio by import or sync. See [interest and returns](../user-guide/interest-and-returns.md#record-interest-from-the-add-on). |
| Deposit insurance | Group terms by | Bank | The custom field that names the bank for the deposit-insurance check. *No check* turns the check off. See [fields and export](../user-guide/fields-and-export.md#deposit-insurance-check). |
| Deposit insurance | Limit per bank, per currency | The add-on's figure | One box per currency your terms are in; a figure you type replaces the add-on's. |
| Need money? | Cash kept aside, per cash account | None | Held out of the planner's available cash for that account. It does not change Wealthfolio balances or Liquidity totals. |
| Inflation | Per currency, % a year | Not set | For the yield after inflation in the Liquidity view. From −50 to 100. The add-on never looks inflation up. Shown only when terms exist. |
| Report a problem | (no setting) | — | Opens [Report a problem](../user-guide/overview.md#report-a-problem), as the link at the bottom of the page does. |

## Templates

Choose which built-in templates your list shows, create, edit, delete, import and export your own templates. See
[templates and rules](../user-guide/templates-and-rules.md).

## Fields

Define the custom fields that every term has. See [fields and export](../user-guide/fields-and-export.md#custom-fields).
