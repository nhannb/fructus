# Fructus documentation

Fructus Cash & Deposits is a Wealthfolio add-on that records fixed-term deposits on cash accounts and calculates their
interest. This index lists every documentation page. The [project README](../README.md) gives a short introduction.

## Getting started

- [Installation](getting-started/installation.md): requirements, installing the add-on, permissions, updates, removal.
- [Your first deposit](getting-started/first-deposit.md): recording one deposit and reading its figures.
- [Configuration](getting-started/configuration.md): every setting.

## User guide

- [How do I…?](user-guide/how-do-i.md): common tasks, each linked to its steps. Start here.
- [Overview](user-guide/overview.md): what the add-on shows, its principles and its known limitations.
- [Term deposits](user-guide/term-deposits.md): the term list, editing and deleting.
- [Deposit lifecycle](user-guide/deposit-lifecycle.md): statuses, maturity, renewal, early withdrawal and other
  scenarios, with diagrams.
- [Interest and returns](user-guide/interest-and-returns.md): the figures, received interest, recording interest.
- [Maturity and renewal](user-guide/maturity-and-renewal.md): procedures for a due term.
- [Withdrawal and termination](user-guide/withdrawal-and-termination.md): the early-withdrawal simulation.
- [Liquidity and planning](user-guide/liquidity-and-planning.md): the Liquidity view and the planner.
- [Templates and interest rules](user-guide/templates-and-rules.md): choosing, creating, importing and exporting.
- [Custom fields, insurance check and export](user-guide/fields-and-export.md).

## Concepts

- [Terminology](concepts/terminology.md): the canonical definitions, and the requirement keywords.
- [Domain model](concepts/domain-model.md): objects, ownership and relationships.
- [How interest is calculated](concepts/interest-calculation.md): an introduction without formulas.
- [Liquidity](concepts/liquidity.md): classes, ladder, notes, yields and the planner.
- [Transaction model](concepts/transaction-model.md): what Fructus reads and writes in Wealthfolio.

## Rule language

- [Introduction](dsl/index.md): purpose, design and limits.
- [Specification](dsl/specification.md): structure and calculation semantics, with formulas and worked examples.
- [Vocabulary](dsl/vocabulary.md): every field and value.
- [Validation](dsl/validation.md): errors and the validation command.
- [Compatibility](dsl/compatibility.md): rule lifecycle, versions and snapshots.
- [Examples](dsl/examples/README.md): rule packs checked by the test suite.

## Architecture

- [Overview](architecture/overview.md): packages, boundaries and data flow.
- [Calculation engine](architecture/calculation-engine.md): modules, public functions, errors.
- [Persistence](architecture/persistence.md): stored data, sources of truth, upgrades.
- [Wealthfolio integration](architecture/wealthfolio-integration.md): manifest, API calls, host adapter.
- [Other host applications](architecture/future-hosts.md): the adapter contract and research (not implemented).

## Development

- [Setup](development/setup.md): environment, commands, preview, building.
- [Project structure](development/project-structure.md): directories and where to change what.
- [Testing](development/testing.md): the checks and how to add tests.
- [Release process](development/release-process.md): versions and release steps.
- [Contributing guide](../CONTRIBUTING.md).
- [Changelog](../CHANGELOG.md).
- [Roadmap](../ROADMAP.md): planned work, and what 1.0.0 needs.
