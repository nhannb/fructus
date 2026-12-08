# The rule language

Fructus describes how a deposit earns interest with **rules** written in a small JSON language. This page explains
what the language is for and how its parts relate. The [specification](specification.md) defines the language
normatively, the [vocabulary](vocabulary.md) lists every field, [validation](validation.md) describes the errors, and
[compatibility](compatibility.md) describes versions and rule updates. [Examples](examples/README.md) contains
complete rule packs that the test suite checks.

Earlier project material calls this language "the JSON DSL" (domain-specific language). This documentation calls it
"the rule language".

## What a rule represents

A **rule** describes the terms under which a fixed-term deposit earns interest:

- how interest is calculated (simple interest, or compound interest at a stated frequency);
- how time is counted (the day-count convention);
- when interest is paid out (at maturity, or monthly, quarterly, semiannually or annually);
- how much tax is withheld from each payment;
- how each payment is rounded;
- what an early withdrawal pays in interest;
- whether money can leave the deposit before maturity at all, and on what conditions;
- which charges an early withdrawal costs, apart from interest.

A rule does **not** contain a principal, a rate, a start date or a term length. Those belong to one deposit. The same
rule therefore serves every deposit of the same kind, whatever its amount or rate.

## Rules and deposits

The language keeps two things apart.

| Concept | What it describes | Where it lives |
|---|---|---|
| Rule | How a product calculates interest, and optionally how the product is sold (usual term lengths, local name, search keywords) | `rules[]` in a rule pack |
| Deposit | One contract: principal, rate, start date, term length, currency | The add-on's stored terms, never a rule pack |

A rule file is therefore only `schemaVersion` and `rules`. The language has no separate product object and no
country field: a product is described by its rule, and a deposit's currency always comes from the Wealthfolio account
it sits on, so a rule never needs one.

A deposit created from a rule keeps a *snapshot* of that rule's version (see
[compatibility](compatibility.md#how-existing-deposits-keep-their-rules)). In the add-on, the newest version of each
rule appears as a *template*.

Example: the built-in rule `vn-maturity` version 1 ("Term deposit, interest at maturity") describes a Vietnamese term
deposit. A user's 100,000,000 VND deposit at 5.5 % for 12 months, created from it, keeps a snapshot of `vn-maturity`
version 1.

## Why declarative JSON and not code

Rules come from other people: built-in packs written by contributors, and packs that users import from files. A rule
written as executable code (JavaScript, a formula language, or an expression evaluator) could do anything that code
can do in the user's Wealthfolio window, including reading the user's financial data. A rule written as data can only
select among behaviours that the engine already implements and tests.

The language is therefore declarative:

- A rule MUST NOT contain executable code, formulas or expressions. The engine has no evaluator for them.
- A rule MUST NOT cause a network request or load another file. The engine performs no input or output.
- Every field and every value comes from a closed list. A field the engine does not know is an error, not ignored, so
  a rule that relies on a feature the engine lacks fails validation instead of producing wrong figures.

The cost of this design is expressiveness: a product whose interest follows a rule outside the vocabulary cannot be
described until the engine implements that behaviour (see [what the language cannot express](#what-the-language-cannot-express)).

## How the engine reads a rule

1. **Parse.** The text is read as JSON. Text longer than 256,000 characters is refused before parsing.
2. **Validate.** The whole pack is checked against schema version 1: every field, type, range and enumeration value,
   then the uniqueness of each rule's identifier and version. All errors are reported together, each
   with the path of the offending value. See [validation](validation.md).
3. **Convert.** A valid rule is converted to the engine's internal `Rules` value (`rulesOfDefinition`). The
   calculation fields become calculation parameters; the descriptive fields (name, sources, limitations, and the
   `product` block) are not used in any calculation.
4. **Snapshot.** When a deposit is created from a rule, the deposit keeps a copy of the converted rules together with
   the rule's identifier and version.
5. **Calculate.** The engine calculates the deposit's figures from its own snapshot, as defined in the
   [calculation semantics](specification.md#5-calculation-semantics).

Validation never changes a rule. The engine does not repair, default or reinterpret an invalid value.

## What the language cannot express

The following products and behaviours cannot be described in schema version 1. They are not supported:

- an account without a maturity date (a flexible savings account);
- a rate that changes during the term (variable, stepped or bonus rates);
- interest that depends on the balance (tiered rates by amount);
- deposits that receive regular contributions on a schedule (recurring-deposit or installment-savings products);
  a one-off top-up is recorded on the deposit instead ([top-ups](specification.md#514-top-ups));
- tax that depends on the depositor (allowances, thresholds, treaty rates);
- interest paid on a schedule that is not a whole number of months from the start date;
- day counts other than Actual/365 (Fixed), Actual/360 and 30/360 (US bond basis);
- compounding of interest that has been paid out;
- early-withdrawal interest calculated on a day count other than Actual/365.

[Examples](examples/README.md#instant-access-term) shows the closest available approximation of an instant-access
product: a fixed-term deposit whose early withdrawal keeps all accrued interest.
