# Custom fields, insurance check and export

This page covers the descriptive data that users attach to terms, the deposit-insurance check that uses it, the CSV
export, and the calendar export that reminds you of maturities. Custom fields are [descriptive metadata](../concepts/domain-model.md#calculation-parameters-and-metadata):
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

Settings → General → **Deposit insurance** → **Group terms by** names the field (Bank, by default) whose value
identifies the bank. For each bank and currency, the add-on adds the principal and the interest earned so far of the
active terms on that bank, and compares the total with the deposit-insurance limit for the currency of the terms'
account. Archived terms are not included. A warning above the list names each bank above its limit.

**Limit per bank**, below it, shows one box per currency your terms are in. Each box shows the add-on's
figure for that currency as a placeholder: AUD 250,000; CNY 500,000; EUR 100,000; GBP 120,000; HKD 800,000;
INR 500,000; JPY 10,000,000; KRW 100,000,000; SGD 100,000; TWD 3,000,000; USD 250,000; VND 125,000,000. Type a figure
to replace one, for example when your country's scheme changes or your bank is covered differently; leave the box
empty to use the add-on's figure. A currency with no figure is not checked.

Values are compared ignoring letter case and surrounding spaces, so "Bank A" and "bank a " are the same bank. Every
active term counts, whatever its template. The add-on's figures are not looked up from any deposit-insurance scheme and can be
out of date.

## CSV export

**Export** offers two spreadsheet files, saved where you choose:

| File | Rows | Columns |
|---|---|---|
| Terms (`term-deposits-<date>.csv`) | One per active term | Account, currency, every custom field, amount (with top-ups, less withdrawals), of which top-ups, withdrawn, rate, APY, template, compounding, day count, interest paid, tax, start, months, due, days left, earned so far (gross and net), at maturity (gross and net), if broken today (net), status, number of renewals |
| Payments (`term-deposits-payments-<date>.csv`) | One per payment of every active term | Date, account, currency, every custom field, kind (payout or maturity), principal returned, interest gross, tax and net, and whether and how it was matched |

Archived terms and their renewal histories are available in the add-on's **Archive** view; they are not included in
these active-term exports.

The files are UTF-8 with a byte-order mark, so spreadsheet programs read accents and CJK text correctly. Dates are
`YYYY-MM-DD`; numbers have no thousands separators or currency signs. A text value that a spreadsheet would treat as a
formula is prefixed with an apostrophe.

## Calendar export

The calendar file puts every coming maturity and interest payment in the calendar you already use, with a reminder
before each. Wealthfolio cannot notify you, but your calendar can.

1. Choose **Export** → **Maturities and payments (calendar)**.
2. Choose where to save `term-deposits-<date>.ics`.
3. Import the file into your calendar application: for example, in Apple Calendar choose **File → Import**, in Google
   Calendar **Settings → Import & export**, in Outlook **File → Open & Export → Import/Export**.

Expected result: one all-day event per payment from today on, of the active terms.

| Event | Title | Reminder |
|---|---|---|
| Maturity | *Bank* deposit matures: principal + interest | 7 days before |
| Interest payment (periodic payout) | *Bank* deposit pays interest: amount | 1 day before |

The title names the term by the field that names the bank (Settings → General → *Deposit insurance*), else by the
first custom field with a value, else by its template. The amounts are what stays in (with top-ups, less withdrawals) and the expected
interest after tax: projections, not money received. Each event's description gives the account, the rate and the
term.

To update the calendar after you add, renew or close terms, export and import the file again. Each event keeps the
same identifier (the term and the day), so a calendar application that honours identifiers updates the event instead
of adding a second one. Events for a term you deleted or closed are not removed: delete them in the calendar.

The file holds bank names and amounts. Importing it into an online calendar stores them with that calendar's
service.
