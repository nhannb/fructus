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
3. Move the entries under *Unreleased* in `CHANGELOG.md` to a section for the new version and date. With the preview
   running, run `npm run screenshots` so the documentation images show this version.
4. Commit: `chore(release): <version>`.
5. Run `npm run bundle`. Install the zip in a Wealthfolio of the minimum supported version, and check that existing
   data loads with unchanged figures.
6. Tag the commit `v<version>` and push the tag.
7. Create a GitHub release for the tag and attach `packages/wealthfolio/dist/wealthfolio-fructus-addon-<version>.zip`.
8. Capture what the release stores, for the upgrade tests: check the tag out in a separate worktree, link its
   engine, run the capture script against it, and commit the fixture. Then add the version to the list in
   `stored-fixtures.test.ts`.

   ```bash
   git worktree add --detach ../rel v<version>
   mkdir -p ../rel/node_modules/@fructus && ln -s "$PWD/../rel/packages/engine" ../rel/node_modules/@fructus/engine
   ln -s "$PWD/node_modules/decimal.js" ../rel/node_modules/decimal.js
   node packages/wealthfolio/scripts/capture-stored.ts ../rel packages/wealthfolio/src/lib/fixtures/stored-<version>.json
   git worktree remove ../rel
   ```

## Compatibility checklist

Before releasing, confirm that:

- the manifest `id` is still `term-deposits`;
- no built-in rule version was changed in place (only new versions added);
- every change to stored data has an upgrade in `load` and a test that figures are unchanged;
- the manifest's permissions changed only if the user documentation was updated in the same release.
