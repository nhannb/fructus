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

## 0.7: top-ups, impact previews, reminders, and guides

- **Child terms for top-ups.** Some deposits accept more money during the term. Each top-up becomes a child term
  under the original term, with its own amount, start date, and rate (the parent's rate unless the bank set another).
  A child term uses the parent's rules and matures with the parent. The parent shows the total of its children.
  Interest added to the deposit by compounding is not a child term: the rules already calculate it.
- **Impact preview.** Before you add or take out money, a chart shows what that action on the chosen date does to
  the term: the interest over the term as it is and after the action, and the change at maturity. The same preview
  appears in three places:
  - **Add money…**: the extra interest the top-up earns until maturity;
  - the early-withdrawal simulation: the cash you receive and the interest you give up;
  - **Need money?**: for each deposit in the plan, the interest you keep and the interest you give up.

  The figures come from each term's own rules, charges, and tax. Nothing is saved until you confirm the action.
- **Calendar export.** Maturity dates and expected interest payments saved as a calendar file (`.ics`), with a
  reminder before each, to import into any calendar application.
- **Task-first guides.** User documentation organised by what you want to do, with screenshots of the Liquidity
  view, the planner, and the other charts.

## 0.8: money taken out during a term

- **Recorded partial withdrawals.** A withdrawal during the term is recorded on the term with its date and amount,
  instead of being only simulated. Figures after that date use the remaining principal.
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
