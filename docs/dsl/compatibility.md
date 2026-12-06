# Rule lifecycle, versions and compatibility

This page explains how rules are created, changed, shared and removed, and why none of these actions changes the
figures of a deposit that already exists. The [specification](specification.md#4-identifiers-and-versions) states the
versioning requirements; this page explains how the engine and the add-on apply them.

## The guarantee

> Updating, replacing or removing a rule MUST NOT change the calculated figures of an existing deposit.
> Only an explicit action by the user on that deposit may move it to different rules.

Two tests enforce the guarantee: `a term keeps the rule version it was made with` and `editing your own (or an
imported) template never changes the terms already made with it` in `packages/wealthfolio/src/lib/settings.test.ts`.

## How existing deposits keep their rules

When a term is created from a template, the add-on stores a **rule snapshot** on the term:

```json
{ "ruleId": "vn-maturity", "ruleVersion": 1, "rules": { "compounding": "simple", "dayCount": "act365", "payout": "maturity", "taxPct": 0, "early": { "kind": "demand", "rate": 0.1 } } }
```

The snapshot holds the complete calculation parameters, not only a reference. The term's figures always come from its
snapshot (`rulesFor` in `packages/wealthfolio/src/lib/settings.ts`), even after its template changes or disappears.

| Template kind | Snapshot `ruleId` | Snapshot `ruleVersion` |
|---|---|---|
| Built-in template | The engine rule's `id` | The engine rule's `version` |
| Own template (created, duplicated or imported) | The template's identifier (for example `own-vn-maturity`) | The template's own version, which starts at 1 (or at the imported rule's version) and rises by one each time its calculation parameters change |
| Custom rules | No snapshot: the term stores its own complete rules | — |

## Lifecycle of a rule

| Action | What happens | Effect on existing terms |
|---|---|---|
| **Create** a template (Settings → Templates → New template, or Duplicate) | A new own template, version 1. | None. |
| **Edit** an own template | The template is saved. If its calculation parameters changed, its version rises by one. | None: each term keeps its snapshot. A term on an older version shows **Update rules to vN…** in its menu. |
| **Update a term** to its template's current version | The add-on shows the term's figures under both versions, side by side. On confirmation the term's snapshot is replaced. | Only that term changes, by the user's choice. Interest already recorded in Wealthfolio is not changed. |
| **Import** a rule pack | After review, the newest version of each selected rule becomes an own template whose version is the imported rule's version. Identifiers are made unique, so an import never overwrites a template. | None. |
| **Install a community rule** | The same as Import: a community rule is a pack file. | None. |
| **Export** own templates | A valid pack with one rule per template, at the template's version, with the template's product details. | None. |
| **Remove** a template | Allowed only when no term uses it and it is not the default for new terms. Built-in templates are removed from the user's list, not deleted. | None. A term whose template has gone keeps its snapshot. |
| **New built-in version** in an add-on release | Both versions stay in the engine's built-in packs. New terms get the new version. | None. Terms on the older version show **Update rules to vN…**. |

### Updating a built-in rule (contributors)

A contributor who corrects a built-in rule MUST add a new version and keep the old one:

1. Copy the rule object within its pack file and raise `version` by one in the copy.
2. Change the copy's calculation parameters, and move the product metadata (`terms`, `depositInsurance` and the others)
   to the copy, because the add-on describes the product with the newest version.
3. Add or update the copy's `examples`.
4. Run `npm test`.

Example: `de-festgeld` version 2 adds `"access": { "early": "not-allowed" }`; version 1 stays in `de.json` for terms
created with it.

## Schema versions

`schemaVersion` identifies the language itself, separately from any rule's `version`. The engine reads schema
version 1 only, and refuses any other value.

### Before 1.0.0: version 1 changes in place

Until Fructus reaches 1.0.0, every change to the rule language is made in schema version 1, and `schemaVersion` stays
`1`. This includes changes that would otherwise need a new schema version: a new field or enumeration value, a new
calculation behaviour, a renamed or removed field or value, or a required field made optional. No migration between
schema versions is written before 1.0.0.

Such a change MUST:

- keep [the guarantee](#the-guarantee): stored snapshots and rules still read, and every existing deposit keeps its
  figures. A spelling that is replaced stays readable, or the add-on rewrites stored data on load with identical
  figures;
- update the built-in packs, the documentation examples, the [vocabulary](vocabulary.md) and the
  [specification](specification.md) in the same change;
- be recorded in the [changelog](../../CHANGELOG.md), marked as breaking when a file that was valid before is refused
  afterwards, or a file written with it is refused by an earlier add-on.

Because unknown fields are errors, an earlier engine refuses a file that uses a newer field or value: the file is not
calculated without the behaviour it relies on. Before 1.0.0 this is accepted.

### From 1.0.0

- A change that adds a field, an enumeration value or a calculation behaviour creates a new schema version.
- The engine SHOULD continue to read version 1 files unchanged, and a migration from version 1 MUST produce identical
  figures for every rule.

## Stored-data compatibility in the add-on

The add-on also upgrades its own stored data. When it reads data written by add-on version 0.1, it maps each old
country preset to the built-in template with the same rules, or keeps the old rules as an own template when they
differ, so that no term's figures change. [Persistence](../architecture/persistence.md#upgrades) describes the stored
format and every upgrade.
