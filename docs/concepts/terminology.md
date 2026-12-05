# Terminology

This page defines the terms that the Fructus documentation uses. Every other page uses these terms with the meanings
given here and links to this page instead of repeating a definition.

Terms are grouped by subject. Within a group, a term appears before the terms that depend on it.

## Products and contracts

- **Fixed-term deposit**: An amount of money placed with a bank for an agreed period at an agreed interest rate. Other names for the same
  product include *term deposit*, *time deposit*, *fixed deposit* (FD) and *certificate of deposit* (CD). Fructus
  supports fixed-term deposits.
- **Term**: The user-interface word for one fixed-term deposit recorded in the add-on. "Add term" creates one. In the source
  code, the add-on's stored record is the `Term` type and the engine's calculation input is the `Deposit` type; both
  describe the same contract.
- **Savings account**: An account without a fixed end date, into which the holder can pay money and from which the holder can withdraw
  money at any time. The balance and often the rate change over time. Fructus does **not** model savings accounts.
  A savings account can be recorded in Wealthfolio as a cash account, and Fructus can hold fixed-term deposits on that
  account, but Fructus calculates no interest for the account's own balance. See
  [Known limitations](../user-guide/overview.md#known-limitations).
- **Principal**: The amount of money placed in a deposit. Interest is calculated on the principal. In the add-on, the principal is the
  term's *Amount*.
- **Nominal rate**: The yearly interest rate stated in the contract, in percent. A rate of 5.5 means 5.5 % a year. The rate does not by
  itself say how often interest compounds.
- **Term length**: The duration of a deposit in whole calendar months, from 1 to 600.
- **Start date**: The calendar date on which the deposit begins. No interest accrues on the start date itself.
- **Maturity date**: The calendar date on which the contract ends: the start date plus the term length in months. When the target month
  has no such day, the maturity date is that month's last day. A deposit started on 31 January for one month matures
  on 28 February (29 February in a leap year).
- **Maturity**: The event of reaching the maturity date. A deposit is *matured* from its maturity date onward, whether or not the
  bank has paid.
- **Bank**: The financial institution that holds the deposit. Fructus records the bank only as a user-defined text field
  (see [Custom field](#settings-and-metadata)).

## Interest

- **Interest**: The amount the bank pays for holding the deposit, in the deposit's currency.
- **Gross interest**: Interest before any tax is withheld.
- **Tax withheld**: The part of gross interest that the bank keeps back and pays to a tax authority on the depositor's behalf. Fructus
  applies one fixed percentage per rule. Fructus does not model anyone's personal tax position.
- **Net interest**: Gross interest minus tax withheld: the amount the depositor receives.
- **Expected interest**: The total interest the contract pays if the deposit runs to its maturity date, calculated from the deposit's rule.
  Expected interest is a projection. It is not money received.
- **Accrued interest**: The part of the expected interest that the deposit has earned up to a given date, whether or not that part has been
  paid out. Accrued interest is a projection. It is not money received.
- **Received interest**: Interest that the bank has actually paid, as recorded in Wealthfolio by an *INTEREST activity*. Received interest is
  the only one of the three kinds of interest that is a fact rather than a calculation.
- **Maturity value**: The principal plus the expected net interest. In the source code, this is `expectedMaturityAmount`. For a deposit
  that pays interest periodically, part of the maturity value is paid out before maturity.
- **Interest payment**: One payment of interest that the contract makes on a known date. A deposit that pays at maturity has one interest
  payment. A deposit that pays periodically has one payment per period. The list of all payments is the deposit's
  *payment schedule*.
- **Payout frequency**: How often a deposit pays interest out: once at maturity, monthly, quarterly, semiannually or annually.
- **Simple interest**: Interest calculated on the principal only. Interest does not earn interest.
- **Compound interest**: Interest calculated on the principal plus the interest already added to it. The *compounding frequency* says how
  many times a year interest is added: daily (365), monthly (12), quarterly (4), semiannually (2) or annually (1).
- **Annual percentage yield (APY)**: The yearly yield that a nominal rate gives once compounding is counted. For simple interest, the APY equals the
  nominal rate.
- **Day-count convention**: The rule that turns the time between two dates into a fraction of a year. Fructus supports Actual/365 (Fixed),
  Actual/360 and 30/360 (US bond basis). The [calculation semantics](../dsl/specification.md#5-calculation-semantics)
  define each one.
- **Rounding**: How an exact interest amount is turned into an amount that a bank can pay, such as whole units for Vietnamese dong
  or cents for euros. Each rule states its number of decimal places and its rounding mode.
- **Projection**: A figure that Fructus calculates from a contract's terms. Expected interest, accrued interest, maturity value and
  early-withdrawal figures are projections. A projection is an estimate. It is not a guarantee of the amount a bank pays.

## Withdrawal and renewal

- **Early withdrawal**: Taking money out of a deposit before its maturity date. A *full* early withdrawal takes the whole principal. A
  *partial* early withdrawal takes part of it and leaves the rest in the deposit on the same terms.
- **Early-withdrawal rule**: The part of a rule that says how much interest an early withdrawal pays, for example "the demand rate for the time
  held" or "the interest earned less three months' interest".
- **Demand rate**: The low interest rate a bank pays on money that can be withdrawn at any time. Some banks pay the demand rate on a
  fixed-term deposit that is withdrawn early.
- **Interest forfeited**: The accrued interest that an early withdrawal gives up: accrued interest minus the interest the withdrawal pays.
- **Penalty (charge)**: Money that the bank charges for an early withdrawal, apart from interest: a fixed fee, a percentage of the amount
  withdrawn, or a break cost. Fructus never records a penalty as negative interest.
- **Access**: Whether and how money can leave a deposit before maturity: allowed or not allowed, after how many days of notice,
  after a minimum holding period, and whether part of the money can be withdrawn.
- **Renewal**: Continuing a deposit for a new period from its maturity date. *Renew with interest* places the principal plus the
  net interest of the ended period into the new period. *Renew principal* places only the principal into the new
  period; the interest is treated as paid out. Some banks renew a deposit automatically; Fructus records a renewal
  only when the user chooses one.
- **Closing a term**: Ending the add-on's record of a term. In the current version, closing a term deletes its record. See
  [Deposit lifecycle](../user-guide/deposit-lifecycle.md).

## Rules and templates

- **Interest rule (rule)**: A declarative description of how a deposit earns interest: calculation method, day count, payout frequency, tax
  withheld, rounding, early-withdrawal rule, access and penalties. A rule has an identifier and a version. Rules are
  written in the [rule language](../dsl/index.md).
- **Rule language**: The JSON format in which rules and product presets are written. The [rule language specification](../dsl/specification.md)
  defines it. Earlier project material calls it the "JSON DSL" (domain-specific language).
- **Product preset (preset)**: A description of a product that people buy, such as "Vietnam, term deposit with interest at maturity": a reference
  to one rule version plus descriptive data such as usual term lengths and the deposit-insurance limit.
- **Rule pack (pack)**: One JSON file that contains rules and presets, usually for one country.
- **Template**: The add-on's word for a product preset as the user sees it. A *built-in template* comes from the built-in rule packs
  and cannot be edited. An *own template* is one that the user created, duplicated or imported.
- **Custom rules**: Rules entered for one term only ("Rules of its own"), without a template.
- **Rule snapshot (snapshot)**: A copy of a template's rules, with the rule's identifier and version, stored on a term when the term is created.
  The term's figures come from its snapshot, so a later change to the template does not change the term.
- **Rule status**: How far a rule has been checked: `generic` (no country's product), `community` (contributed, not checked against a
  bank's terms) or `verified` (checked, with sources).

## Wealthfolio

These terms belong to [Wealthfolio](https://wealthfolio.app), the portfolio tracker in which the Fructus add-on runs.

- **Wealthfolio**: A local-first desktop and self-hosted application for tracking investments and cash. Wealthfolio owns accounts,
  activities, balances and net worth.
- **Add-on**: A package that extends Wealthfolio with its own pages. Fructus Cash & Deposits is a Wealthfolio add-on.
- **Account**: A Wealthfolio account. Each account has a type and one currency. Fructus uses accounts of type `CASH` only.
- **Activity**: A Wealthfolio transaction on an account, such as a deposit, a withdrawal or an interest payment. Each activity has a
  type.
- **INTEREST activity**: A Wealthfolio activity of type `INTEREST`. It records interest received on an account. Wealthfolio counts it in the
  account's balance and in net worth.
- **Base currency**: The currency in which Wealthfolio reports a portfolio's total value. Fructus reads it once, to suggest templates for
  the user's country.
- **Add-on storage**: A per-add-on key-value store that Wealthfolio keeps in its own database. Fructus keeps its terms, settings and
  posting log there.

## Settings and metadata

- **Custom field**: A user-defined property of every term, such as *Bank*, *Note* or *Certificate number*. A custom field is descriptive
  metadata: it never changes a calculated figure.
- **Calculation parameter**: An input that changes a calculated figure: principal, rate, start date, term length and the rule's fields. Fructus
  keeps calculation parameters separate from descriptive metadata such as custom fields, a template's local name or its
  search keywords.
- **Posting**: Creating an INTEREST activity in Wealthfolio for one interest payment. Posting is the only write that Fructus makes
  to Wealthfolio's records, and it happens only when the user presses **Record**. See
  [Transaction model](transaction-model.md).
- **Posting log**: The add-on's list of the interest payments it has posted, used to prevent posting the same payment twice.

## Liquidity

- **Liquidity class**: Whether money can be withdrawn now: *available* (now, without cost), *restricted* (at a cost or after notice) or
  *locked* (not before maturity). See [Liquidity](liquidity.md).
- **Maturity ladder**: Principal grouped by when it can be withdrawn without cost: now, within 30 days, 31–90 days, 91–180 days,
  181–365 days, or later.
- **Real yield**: The yield after inflation, from an inflation rate that the user enters. Fructus never looks an inflation rate up.

## Requirement keywords

The keywords **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** in the specification and contributor
documentation are to be interpreted as described in [BCP 14](https://www.rfc-editor.org/info/bcp14) (RFC 2119 and
RFC 8174) when, and only when, they appear in capitals:

- **MUST** and **MUST NOT** state an absolute requirement. Each one is testable, and a change that violates one is
  not accepted.
- **SHOULD** and **SHOULD NOT** state a requirement that a contributor may depart from only for a stated reason.
- **MAY** states an option.
