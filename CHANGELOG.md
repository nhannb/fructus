# Changelog

All notable changes to the Fructus Cash & Deposits add-on are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org)
as described in the [release process](docs/development/release-process.md). Versions 0.2 and 0.3 were test builds
and were not published; their changes are part of 0.4.0.

## Unreleased

### Changed

- The add-on's package is renamed `wealthfolio-fructus-addon`, after Wealthfolio's naming pattern for add-ons, so the
  release file is now `wealthfolio-fructus-addon-<version>.zip`. The add-on id stays `term-deposits`, so the add-on's
  stored data is unaffected.
- The repository is renamed to match: [nhannb/wealthfolio-fructus-addon](https://github.com/nhannb/wealthfolio-fructus-addon).
  Old links redirect. **Report a problem** opens issues there.

## 0.8.0 (2026-12-09)

### Added

- **Money in and out**: money added to a term during its period, and money taken out of it, is recorded under the
  term's row, in a grid edited like Wealthfolio's Activities page: **›** opens it, **Add money** or **Take money out**
  in the term's menu starts a new row, and changes wait for **Save**. The term's Amount is what stays in ("incl. 2
  top-ups · 1 withdrawal").
- **Top-ups** (*Money in*): each earns interest from its own day, at its own rate or the term's, and matures with the
  term; each payment is one amount, rounded once. Liquidity, the planner, insurance, renewal and the exports count
  them. Stored as the term's `children`, as prepared in 0.7.
- **Withdrawals** (*Money out*): each takes from the original amount and each top-up in proportion; what stays in
  earns as before, and the part taken out is settled on its day by the term's early-withdrawal rule, less interest it
  was already paid. Earned and At maturity include what each withdrawal settled; renewal, the Archive, the Liquidity
  view, the planner and the exports follow. Stored as `withdrawals` on the term; an add-on before 0.8 drops them when
  it saves the term. The engine takes `withdrawals` on a deposit and reports what each settles
  ([specification 5.15](docs/dsl/specification.md#515-withdrawals)). **Record interest** doesn't offer the settled
  interest: record what the bank paid in Wealthfolio with the money.
- **Impact preview**: while you edit a term's money in and out, a chart shows the term's interest as it is and with
  your changes, and the change at maturity. **What if I break this term…** shows the cash you get, the interest in
  total after breaking it, and what it gives up, with the drop on the day. Figures come from each term's rules;
  nothing is saved by the preview.

### Changed

- **What if I withdraw early…** becomes **What if I break this term…**: it simulates taking out the whole term on a
  day, and no longer takes an amount. To try taking out part of a term, add a *Money out* row in its money in and out
  and discard it; **Need money?** still plans partial withdrawals across terms.
- **CSV export**: the terms file's *Amount* is what stays in, with new *Of which top-ups* and *Withdrawn* columns
  after it.
- **README**: the front page shows the features that set the add-on apart, in a grid of screenshots.

## 0.7.0 (2026-12-09)

### Added

- **Calendar export**: **Export → Maturities and payments (calendar)** saves an `.ics` file with every coming maturity
  (reminder 7 days before) and interest payment (1 day before), to import into any calendar application.
- **How do I…?**: a page of common tasks, each linked to its steps. The Liquidity and planning guide is organised by
  question, and the guides show screenshots of the planner, the charts, the Archive and the dialogs.
- **Screenshots**: `npm run screenshots` retakes the documentation images from the preview with headless Chrome.
- **Need money?**: for each deposit a plan breaks, a bar shows its interest at maturity after tax: what you keep,
  what you give up, and the charges on top.
- **Child terms** (groundwork): the engine calculates money added during a term, from its own day and maturing with
  the term, and a term can store it as `children`. Each child term keeps only its day, amount, and own rate or fields,
  and inherits everything else from its parent. Nothing in the add-on adds child terms yet.

### Changed

- **Liquidity**: the *Against inflation* card is now one item of the classes card: the yield after tax, and what is
  left after the inflation you set (or **Compare with inflation** to set one).
- **Need money?**: the planner opens in a side panel, from the header or from **Need more? Plan a withdrawal** under
  *Available*, instead of taking the top of the Liquidity view.
- **Need money?**: each plan shows one cost, and each step one line of detail and what you get from it, instead of
  repeating the interest forfeited, charges and cost on several lines.
- **Report a problem** is no longer in Settings → General; it stays at the bottom of the page and next to a load
  error.

### Fixed

- **Report a problem**: **Report on GitHub** did nothing in Wealthfolio, which does not let add-ons open links. The
  dialog now shows the bug report link with **Copy link**, to paste into a browser.

## 0.6.0 (2026-12-08)

The first stable 0.6 release. It also includes every change of 0.6.0-beta.1, listed below it.

### Added

- **Report a problem**, at the bottom of the page, on a load error, and in Settings: opens a GitHub bug report with the
  add-on version, environment and any error message filled in, and no amounts, accounts or bank names; **Copy
  details** copies them instead. The repository has a bug report form.
- **Archive**: closing a due term keeps it in a new **Archive** view, with its closing day and final interest
  (the matched payment, or the projection), instead of deleting it. It can be reopened or deleted permanently, and
  its interest stays matched to it, so it is never counted for another term on the same account. Each renewal now
  records what went into the next period (paid interest, expected interest, or none) and the rules the period used.
  The Archive groups closed terms by year, newest first, titles each by its bank, and shows every period it ran
  (the closed one last), the interest over all of them, and the rules wherever they changed.
- **Need money?**: plans count the net cash each step brings, after interest given up and charges, and show the
  principal withdrawn, net proceeds, when they arrive, interest forfeited and charges apart. A cash reserve per
  account (Settings → General) keeps money out of plans without changing any balance.

### Changed

- **Need money?**: a partial withdrawal is found in 3 to 5 simulations instead of about 27, and a plan is kept until
  its inputs change, so typing an amount stays responsive with many terms.

### Fixed

- **Need money?**: terms on an account whose recorded principal is more than its balance are left out of plans, and
  the Liquidity view says which accounts to reconcile. An account with no known balance is shown as not checked
  instead of as a zero balance.
- **Interest matching**: the interest the bank paid for a renewed term's ended period stays matched to that period,
  so it is never counted for another term due around the same day on the same account.

## 0.6.0-beta.1 (2026-12-06)

### Changed

- **Rule language (breaking)**: calculation methods are now `simple` and `compound` instead of `simple-interest` and
  `compound-interest`. Existing JSON rule packs using the old names must be updated before import.
- **Rule language (breaking)**: product metadata (`localName`, `keywords`, `terms`, `depositInsurance`, `note`) moves
  into an optional `product` block, apart from fields that affect calculations. Packs written by 0.4 and 0.5,
  including exports of own templates, must be updated before import. Stored templates and terms are unaffected.
- **Deposit insurance**: limits are set per currency in Settings → General (**Deposit insurance per bank**), with
  defaults for 12 currencies, instead of on each template. The check covers every term, including Custom terms, under
  its account currency's limit. Limits from own templates are moved to settings on load. `depositInsurance` is no
  longer a valid rule field.

## 0.5.0 (2026-12-06)

### Changed

- **Rule editor**: a visual builder with the common fields up front and an Advanced section, and a JSON view to copy
  and paste rules in the rule file format. The early-withdrawal rate and its optional steps are one control; a rate
  with no steps is saved as `demand`, or `none` at 0%.
- **Engine**: `demand` and `none` stay in the rule language as shorthand, and the engine evaluates them as `tiered`
  with no steps (`resolveEarly`): one calculation path, identical figures.
- **Rule language**: until 1.0.0, every change is made in schema version 1 instead of a new schema version
  ([compatibility](docs/dsl/compatibility.md#schema-versions)).

### Fixed

- **Coming in by month**: choosing a span with nothing coming in no longer hides the card and its span toggle; the
  card says so, and stays hidden only when nothing comes in over 24 months.

## 0.4.0 (2026-12-06)

### Added

- **Interest engine** `@fructus/engine`: exact decimal arithmetic in place of floating point, with a calculation
  breakdown and the assumptions behind every figure. Every figure of version 0.1 is unchanged.
- **Rule language**: interest rules as strictly validated JSON rule packs (schema version 1: `schemaVersion` and
  `rules`), each rule optionally carrying its product details (usual terms, deposit-insurance limit, local name,
  keywords), with executable worked examples, `npm run validate-rules`, and a specification.
- **Built-in templates** for 20 products in 12 countries and two generic templates, replacing the 0.1 country presets.
- **Rule snapshots**: every term keeps the rules it was made with. A newer version of a built-in or own template never
  changes an existing term; **Update rules to vN…** moves one term explicitly, after a side-by-side comparison.
- **Template library** (Settings → Templates): search, add and remove built-ins; create, duplicate, edit and delete
  own templates; import and export rule packs, with a review of each rule before it is added.
- **Add term** wizard in three steps: product, deposit details, review.
- **Liquidity** view: available, restricted and locked money per currency; the maturity ladder; a maturity timeline;
  money coming in by month; timing notes; expected, accrued and received interest; yield after tax and after an
  inflation rate the user sets.
- **What if I withdraw early…**: a simulation of a full or partial early withdrawal, with the contract's access rules
  and charges reported apart from interest.
- **Need money?**: an emergency withdrawal planner that proposes the lowest-cost way to raise an amount by a date.
- **Record interest, once**: a posted INTEREST activity has a deterministic identifier, a metadata reference and an
  entry in a posting log, so the same payment is never recorded twice.
- **Custom fields** (text, number, date, choice), shown as columns or not; the deposit-insurance check groups by any
  field.
- **CSV export** of terms and of payments.
- A narrow-screen layout with cards instead of the table.
- A rounding setting in the rule editor (*Each payment rounded to*), so own templates can calculate to the cent.

### Changed

- The add-on is named **Fructus Cash & Deposits**; the release file is `fructus-wealthfolio-<version>.zip`. The
  add-on identifier stays `term-deposits`, so stored terms and settings carry over.
- Editing an own template no longer changes the figures of terms that already use it.
- New permission: Files `openSaveDialog` (export).
- The template library is one searchable list. Every built-in template is in it at first; there is no country
  grouping and no guess from the base currency, so the add-on no longer reads Wealthfolio's settings.

### Fixed

- Numeric columns were not right-aligned inside Wealthfolio (its stylesheet has no `text-right`).
- Sums of amounts in the add-on use decimal arithmetic.
- Rule validation refuses impossible dates, negative principals and limits, and share-of-term steps above 100 %.

### Upgrade notes

Data from 0.1 is upgraded on first load without changing any figure: the country preset becomes the matching built-in
template (or an own template with the old rules), bank and note become custom fields, and terms with their own rules
become Custom. Terms on own templates receive a rule snapshot of the template as it is at that moment.

## 0.1.0 (2026-12-05)

First release, as "Term Deposits for Wealthfolio".

- Terms on cash accounts: bank, amount, rate, start, months, note; add, edit, delete.
- Interest rules: simple or compound, Actual/365, Actual/360 or 30/360, paid at maturity or periodically, tax
  withheld, early-withdrawal rule; country presets (VN, JP, KR, CN, TW, HK, SG, US, generic), per-term overrides.
- Earned so far, at maturity (net of tax), APY, value if broken today, days left, next maturity.
- INTEREST activities matched to each payment due; paid, waiting or late; missed periodic payouts.
- Renew with interest, renew principal at a new rate, or close; renewal history.
- Warnings: terms above an account's balance; deposits at one bank above the insured limit.
- Optional: record a due payment as an INTEREST activity.
