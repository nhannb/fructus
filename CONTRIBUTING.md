# Contributing to Fructus

This guide explains how to set up the project, how to make and submit a change, and what each kind of change must
include. It applies to code, interest rules and documentation.

## Requirement keywords

The keywords **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** in this guide and in the documentation are
used as defined in BCP 14 (RFC 2119 and RFC 8174), when they appear in capitals:

- **MUST** and **MUST NOT**: an absolute requirement. A contribution that does not meet it is not merged. Every MUST is
  either checked by `npm run check` or by the review checklist below.
- **SHOULD** and **SHOULD NOT**: a requirement that a contribution may depart from only with a reason stated in the
  pull request.
- **MAY**: an option.

## Before you start

1. Read the [architecture overview](docs/architecture/overview.md) and the [domain model](docs/concepts/domain-model.md).
2. Set up the environment as described in [development setup](docs/development/setup.md), and run `npm run check`.
3. For anything larger than a small fix, open an issue first that describes the problem and the intended change.

## Project principles

A contribution MUST keep these properties. Each is explained in the linked page.

| Principle | Where it is explained |
|---|---|
| Local-first: no hosted backend, no network request, no telemetry. | [Overview](docs/user-guide/overview.md#principles) |
| Manual entry first: no bank integration, and never any banking credential. | [Overview](docs/user-guide/overview.md#principles) |
| Wealthfolio keeps the only ledger; the add-on creates only INTEREST activities, only on request, and never updates or deletes an activity. | [Transaction model](docs/concepts/transaction-model.md) |
| Interest rules are data: no executable code, expressions or external references. | [Rule language](docs/dsl/index.md#why-declarative-json-and-not-code) |
| Updating or removing a rule never changes an existing deposit's figures. | [Compatibility](docs/dsl/compatibility.md) |
| Calculations are deterministic, use decimal arithmetic, and live in the engine, not in the user interface. | [Calculation engine](docs/architecture/calculation-engine.md) |
| Expected, accrued and received interest stay distinct; amounts in different currencies are never added. | [Domain model](docs/concepts/domain-model.md) |
| Calculation parameters stay separate from descriptive metadata. | [Domain model](docs/concepts/domain-model.md#calculation-parameters-and-metadata) |

## Making a change

1. Create a branch from `main`.
2. Make the change, with its tests and its documentation in the same commit or pull request.
3. Run `npm run check`. It MUST pass.
4. Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org) form:
   `type(scope): summary`, where `type` is `feat`, `fix`, `docs`, `test`, `refactor` or `chore`, and `scope` is one
   of `engine`, `dsl`, `rules`, `wealthfolio`, `deposits`, `liquidity`, `library`, `settings`, `playground` or
   `docs`. Example: `fix(engine): round accrued interest of a running period once`.
5. Open a pull request that states what changed, why, and how it was verified.

### Review checklist

A pull request MUST:

- pass `npm run check`;
- include tests for new or changed behaviour;
- update the documentation page that describes the changed behaviour, and the [changelog](CHANGELOG.md) under
  *Unreleased* for a user-visible change;
- not add a dependency to `@fructus/engine`;
- not add a Wealthfolio permission without documenting it in [installation](docs/getting-started/installation.md#permissions);
- not change a stored format without an upgrade in `load` and a test that figures are unchanged
  ([persistence](docs/architecture/persistence.md#upgrades)).

## Changing a financial calculation

A change to how any figure is calculated MUST include:

1. **The intended behaviour**, in words, in the pull request.
2. **The formula or rule**, added to or changed in the [specification](docs/dsl/specification.md#5-calculation-semantics).
3. **The assumptions** behind it: for example the day-count reading, when rounding happens, how tax applies.
4. **Tests** in the engine package that state expected figures as decimal strings derived independently of the code
   (by hand or from a bank's own figures), not copied from the code's output.
5. **Boundary tests**: the start and maturity dates, a leap year, month ends, a zero rate, and the smallest and largest
   allowed values of each new parameter.
6. **At least one worked example** in the specification, and in `docs/dsl/examples/` when the change is visible in the
   rule language.
7. **Documentation updates** in every page that describes the figure.

A change MUST NOT alter a golden figure in `packages/engine/src/interest.test.ts` or an `examples[]` figure of an
existing built-in rule version. If an existing result is wrong, the correction is a new rule version (for rule
behaviour) or a documented breaking change (for engine behaviour), never a silent edit.

### Adding a calculation method or behaviour

1. Extend the internal model in `packages/engine/src/rules.ts`.
2. Implement it in the calculation module (`interest.ts`, `daycount.ts` or `withdrawal.ts`).
3. Extend the [rule language](#adding-a-rule-language-field-or-value) so that rules can select it.
4. Describe it in the `assumptions` text that `calculate` returns, so that users see it.
5. Meet every requirement of the previous section.

### Adding a rule-language field or value

A new field or enumeration value is a change to the public rule language. It MUST:

1. be added to `packages/engine/src/rule-schema.ts`: the type, the validator (with a range for every number and a
   closed list for every string), and `rulesOfDefinition` / `definitionOfRules`;
2. before 1.0.0, be made in schema version 1 and keep every existing deposit's figures; from 1.0.0, be optional, or
   the schema version MUST be raised and a migration provided
   ([schema versions](docs/dsl/compatibility.md#schema-versions));
3. have validation tests for valid values, invalid types, out-of-range values and unknown neighbouring fields;
4. be documented in the [vocabulary](docs/dsl/vocabulary.md) with every attribute, and in the specification's
   calculation semantics;
5. have an example pack in `docs/dsl/examples/`, and an invalid example when it introduces a new kind of error.

Older engines refuse files that use the new field, because unknown fields are errors. This is intended.

## Contributing an interest rule

Interest rules for real products are the most useful contribution. A rule describes a product's terms; it never
contains personal data.

1. **Find authoritative terms**: the bank's published deposit terms, a regulator's page, or the law. Note the title
   and an `https://` link of each source.
2. **Write the rule** in `packages/engine/rules/<country>.json`, with its `product` block (usual `terms`,
   `localName`, `keywords`, `note`). A country's deposit-insurance limit goes in `DEFAULT_INSURANCE`
   (`packages/wealthfolio/src/lib/insurance.ts`), not in the rule. The file name is only a way to organise the repository. For a
   new file, add it to `packages/engine/src/builtins.ts`. Use the [vocabulary](docs/dsl/vocabulary.md), and try the rule in the
   playground (`npm run playground`), where the form and the JSON edit the same rule.
3. **Add worked examples** with figures from a real statement or the bank's own calculator. An example computed only by
   Fructus guards against regressions but proves nothing about the bank; say which kind it is in `description`.
4. **List limitations**: what the rule leaves out or simplifies.
5. **Validate**: `npm run validate-rules -- packages/engine/rules/<country>.json`, then `npm run check`.
6. **Set the status**: `community` unless the rule was checked against the sources and has an example from the bank,
   in which case `verified`.

Requirements for country-specific rules:

- A rule for a country's product MUST cite authoritative `sources`, or MUST state in `limitations` and `description`
  that it is based on general descriptions and what was assumed.
- A rule MUST NOT state bank rates, tax treatment or regulations that the sources do not support. Rates are not part
  of a rule at all.
- Correcting a published built-in rule MUST add a new version and keep the old one
  ([compatibility](docs/dsl/compatibility.md#updating-a-built-in-rule-contributors)).

### Privacy

Rule files and issue reports are public. Contributors MUST NOT include banking passwords, authentication credentials,
account numbers, card numbers, statements with personal data, or any other sensitive account information. When a
statement is the source of an example, copy only the amounts, rate and dates.

## Documentation contributions

- Documentation lives in Markdown under `docs/`, which is the canonical source; it MUST NOT rely on features specific
  to one hosting service. Diagrams are Mermaid code blocks.
- Define a concept once, in its canonical page (usually the [terminology](docs/concepts/terminology.md)), and link to
  it elsewhere.
- Follow the writing standard: define terms before using them, one idea per sentence, active voice, prerequisites
  before steps and expected results after them, no marketing language, and no feature described as supported unless
  it is implemented and tested. Label planned behaviour as planned.
- Run `npm run check:docs` for links, and `npm test -w @fructus/engine` for rule examples in the documentation.

## License

By contributing, you agree that your contribution is released under the project's [MIT License](LICENSE).
