# Release process

This page describes how a version of the add-on is released. Only the add-on is released; the engine and the
playground are private workspace packages and are not published.

## Version numbers

The add-on follows [Semantic Versioning](https://semver.org): MAJOR.MINOR.PATCH.

- **PATCH**: corrections that change no stored format and no figure of an existing term.
- **MINOR**: new functionality; new built-in rule versions; stored-data upgrades that keep every figure.
- **MAJOR**: a change that removes functionality or that existing data cannot be upgraded to automatically.

The version appears in two places, which MUST be equal: `packages/wealthfolio/package.json` (`version`) and
`packages/wealthfolio/manifest.json` (`version`).

The rule language's `schemaVersion` and each rule's `version` are independent of the add-on's version (see
[compatibility](../dsl/compatibility.md)).

## Steps

1. Make sure the branch is up to date and `npm run check` passes.
2. Set the new version in `packages/wealthfolio/package.json` and `packages/wealthfolio/manifest.json`, and run
   `npm install` to update `package-lock.json`.
3. Move the entries under *Unreleased* in `CHANGELOG.md` to a section for the new version and date.
4. Commit: `chore(release): <version>`.
5. Run `npm run bundle`. Install the zip in a Wealthfolio of the minimum supported version, and check that existing
   data loads with unchanged figures.
6. Tag the commit `v<version>` and push the tag.
7. Create a GitHub release for the tag and attach `packages/wealthfolio/dist/fructus-wealthfolio-<version>.zip`.

## Compatibility checklist

Before releasing, confirm that:

- the manifest `id` is still `term-deposits`;
- no built-in rule version was changed in place (only new versions added);
- every change to stored data has an upgrade in `load` and a test that figures are unchanged;
- the manifest's permissions changed only if the user documentation was updated in the same release.
