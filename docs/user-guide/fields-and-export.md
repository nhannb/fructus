# Custom fields, insurance check and export

This page covers the descriptive data that users attach to terms, the deposit-insurance check that uses it, and the
CSV export. Custom fields are [descriptive metadata](../concepts/domain-model.md#calculation-parameters-and-metadata):
they never change a calculated figure.

## Custom fields

Every term has the same set of custom fields. The default set is **Bank** (text, shown as a column) and **Note**
(text).

Settings → **Fields** lets you:

- add a field with a label and a type: **text**, **number**, **date** or **choice** (with a list of options);
- rename, reorder or delete a field;
- tick **Column** to show the field as a column in the term table.

Values are optional. A non-empty value is checked against its type when a term is saved: a number field accepts
digits with optional thousands separators, a date field accepts a calendar date, and a choice field accepts one of its
options. Deleting a field hides it; values that terms already have are kept in storage.

## Deposit-insurance check

Settings → General → **Deposit insurance check groups terms by** names the field (Bank, by default) whose value
identifies the bank. For each bank and currency, the add-on adds the principal and the interest earned so far of the
terms on that bank, and compares the total with the deposit-insurance limit of the terms' templates (the lowest, when
they differ). A warning above the list names each bank above its limit.

Values are compared ignoring letter case and surrounding spaces, so "Bank A" and "bank a " are the same bank. Terms on
Custom rules, and terms whose template has no limit or a limit in another currency, are not checked. The limits are
those in the templates; they are not looked up from any deposit-insurance scheme and can be out of date.

## CSV export

**Export** offers two files, saved where you choose:

| File | Rows | Columns |
|---|---|---|
| Terms (`term-deposits-<date>.csv`) | One per term | Account, currency, every custom field, amount, rate, APY, template, compounding, day count, interest paid, tax, start, months, due, days left, earned so far (gross and net), at maturity (gross and net), if broken today (net), status, number of renewals |
| Payments (`term-deposits-payments-<date>.csv`) | One per payment of every term | Date, account, currency, every custom field, kind (payout or maturity), principal returned, interest gross, tax and net, and whether and how it was matched |

The files are UTF-8 with a byte-order mark, so spreadsheet programs read accents and CJK text correctly. Dates are
`YYYY-MM-DD`; numbers have no thousands separators or currency signs. A text value that a spreadsheet would treat as a
formula is prefixed with an apostrophe.
