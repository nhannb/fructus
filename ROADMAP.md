# Roadmap

This page lists planned work. Nothing here is implemented yet; the [changelog](CHANGELOG.md) records what is. The
order is a plan, not a promise. To suggest an item, open an [issue](https://github.com/nhannb/fructus/issues).

## Next: 0.6.x

- **0.6.1**: fix *Report a problem*, whose link cannot open inside Wealthfolio's add-on sandbox. The fix shows the
  link to copy instead.
- **Check in a real Wealthfolio**: install each release in Wealthfolio and confirm that existing data loads with
  unchanged figures.
- **Check recorded interest**: confirm that Wealthfolio keeps the activity id the add-on sends, so that recording the
  same payment twice cannot create two activities.

## 0.7: reminders, guides, and groundwork for child terms

- **Child terms (groundwork).** The engine calculates money added during a term, and a term can store it as child
  terms. A child term keeps only its day, amount, and own rate or fields, and inherits everything else from its
  parent. Nothing in the add-on adds child terms yet: that comes in 0.8.
- **Need money? impact.** For each deposit a plan breaks, the interest you keep and the interest you give up.
- **Calendar export.** Maturity dates and expected interest payments saved as a calendar file (`.ics`), with a
  reminder before each, to import into any calendar application.
- **Task-first guides.** User documentation organised by what you want to do, with screenshots of the Liquidity
  view, the planner, and the other charts.

## 0.8: money in and out during a term

- **Allowed by the rules.** A new rule field, `access.topUp`, says whether a product accepts money during the term,
  next to `access.partial` for withdrawals. A term offers only what its rules allow.
- **Money in / out.** One dialog for adding and taking out money. The **+** or **−** sign at the start of the amount
  sets the direction and toggles between the two when the rules allow both. Both directions are recorded on the term
  as child terms: money in as a positive amount, money out as a negative one.
- **Impact preview.** While you choose the amount and date, a chart shows the term's interest as it is and after the
  change, and the change at maturity: the extra interest of a top-up, or the cash a withdrawal brings and the interest
  it gives up.
- **Child terms under their term.** Each term's top-ups and withdrawals as rows under it, with their own figures; the
  term shows the totals.
- **Balance warning.** When an account's terms add up to more than its Wealthfolio balance, the account says by how
  much and names the most recent change, and the dialog warns before you save.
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
- 0.7's and 0.8's stored data have been through at least one release with no format change;
- the add-on has been used through at least one full cycle of maturity, payment, and renewal in a real Wealthfolio.

## Not planned

- Bank connections, or entering bank credentials.
- Network requests or telemetry.
- Totals that add amounts in different currencies.
- Moving money: Wealthfolio stays the only ledger.
