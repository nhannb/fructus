# Contributing to Fructus

Thanks for helping! Small fixes, typo corrections, bug reports and new interest rules are all welcome. You don't need
to read everything below: pick the part that matches what you want to do.

## Found a bug?

In the add-on, select **Report a problem** at the bottom of the page and copy the link it gives you. It fills in the
version and environment for you. Or
[open a bug report](https://github.com/nhannb/wealthfolio-fructus-addon/issues/new?template=bug_report.yml) directly.

Please use made-up numbers. Never post account names, balances, bank logins or statements.

## Setting up

You need Node.js 22.18 or later.

```bash
npm install
npm run check      # everything CI runs: types, tests, builds, doc links
npm run preview    # the add-on with fake data, http://localhost:5174
npm run playground # try interest rules in the browser, http://localhost:5175
```

More in [development setup](docs/development/setup.md).

## Sending a change

1. Fork, branch from `main`, make your change.
2. Add a test if you changed behaviour, and update the doc page that describes it.
3. Make sure `npm run check` passes.
4. Open a pull request saying what you changed and why.

For something big, open an issue first so we can agree on the idea before you spend time on it.

Commit messages in the `type(scope): summary` style are nice, for example `fix(engine): round accrued interest once`.
Not a blocker.

## Contributing an interest rule

This is the most useful thing you can add: a rule describing a deposit product in your country.

1. Find the product's terms: the bank's published terms, the regulator, or the law. Keep the links.
2. Add the rule to `packages/engine/rules/<country>.json` (a new file also goes in
   `packages/engine/src/builtins.ts`). The [vocabulary](docs/dsl/vocabulary.md) lists every field, and the playground
   lets you build it with a form.
3. Add an example or two, ideally with figures from a real statement or the bank's calculator.
4. Run `npm run validate-rules -- packages/engine/rules/<country>.json`.
5. Mark it `community`, unless you checked it against the sources and a real bank figure (then `verified`).

Please cite sources, or say in `limitations` what you assumed. To fix a rule that has already shipped, add a new
`version` and keep the old one, so existing deposits keep their figures.

## Changing a financial calculation

Money figures need extra care. In the pull request, explain what the figure should be and why. Add tests whose
expected values you worked out by hand or from a bank, not copied from the code's output. Cover the edges: start and
maturity dates, leap years, month ends, a zero rate.

Don't change an existing golden figure or a built-in rule's example to make a test pass. If an old result is wrong,
say so in the pull request and we'll decide how to fix it without moving anyone's existing deposits.

## A few things Fructus never does

These keep the add-on safe to trust. A change that breaks one won't be merged.

- No network requests, telemetry or bank connections.
- Wealthfolio stays the only ledger: the add-on only creates INTEREST activities, and only when the user asks.
- Interest rules are plain data, never code.
- An update never changes the figures of a deposit someone already has.
- Different currencies are never added together.

## Writing documentation

This is the one strict part. Pages under `docs/` follow NASA technical-writing style:

- plain words, active voice, one idea per sentence;
- define a term before you use it, and spell out abbreviations the first time;
- procedures as numbered steps, starting with prerequisites and ending with the expected result;
- describe only what the add-on does today, and label anything planned as planned;
- no marketing language.

Run `npm run check:docs` to check the links.

## License

By contributing, you agree that your work is released under the [MIT License](LICENSE).
