# Roadmap

This page lists planned work. Nothing here is implemented yet; the [changelog](CHANGELOG.md) records what is. The
order is a plan, not a promise. To suggest an item, open an [issue](https://github.com/nhannb/wealthfolio-fructus-addon/issues).

## Next: 0.8.x

- **Check in a real Wealthfolio**: install each release in Wealthfolio and confirm that existing data loads with
  unchanged figures.
- **Check recorded interest**: confirm that Wealthfolio keeps the activity id the add-on sends, so that recording the
  same payment twice cannot create two activities.

## 0.9: rules and checks for money in and out

- **Allowed by the rules.** A new rule field, `access.topUp`, says whether a product accepts money during the term,
  next to `access.partial` for withdrawals. A term offers only what its rules allow.
- **Balance warning.** When an account's terms add up to more than its Wealthfolio balance, the account says by how
  much and names the most recent change, and the money in and out grid warns before you save.
- **Recorded early closing.** Closing a term before maturity moves it to the Archive with the interest the rules
  pay on that date.

## Later

- **Rate changes during a term.** A rate that changes on given dates, for variable-rate and stepped-rate products.
- **Account dates and interest terms from Wealthfolio.** If Wealthfolio adds opening, maturity, and interest-rate
  fields to accounts ([wealthfolio#2693](https://github.com/wealthfolio/wealthfolio/issues/2693),
  [wealthfolio#2694](https://github.com/wealthfolio/wealthfolio/issues/2694)), the add-on reads them, so they are
  entered once.
- **Opening links.** When Wealthfolio releases a way for add-ons to open links, *Report a problem* opens the bug
  report directly. This needs an extra permission, which is decided at that time.
- **Wealthfolio add-on catalog.** List Fructus in the catalog, so it can be installed from inside Wealthfolio.
- **More verified rules.** Built-in templates checked against banks' published terms, with sources and examples
  from real statements.
- **Translations.** The add-on's text in languages other than English.

## 1.0.0

1.0.0 freezes the rule language and the stored data format: after it, a change to either needs a new version and an
upgrade. It is released when:

- every item under *Next* is done;
- 0.7's and 0.8's stored data (child terms and withdrawals) have been through at least one release with no format change;
- the add-on has been used through at least one full cycle of maturity, payment, and renewal in a real Wealthfolio.

## Not planned

- Bank connections, or entering bank credentials.
- Network requests or telemetry.
- Totals that add amounts in different currencies.
- Moving money: Wealthfolio stays the only ledger.
