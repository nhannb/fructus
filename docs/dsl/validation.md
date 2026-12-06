# Rule validation and errors

This page describes how the engine checks a rule pack before it uses any of the pack's rules, what each kind of error
looks like, and how to validate a rule file during development. The [vocabulary](vocabulary.md) lists the constraints
that each field must meet.

## Policy

1. Validation **rejects**; it never warns and never repairs. A pack with one or more errors is refused as a whole, and
   none of its rules is used.
2. **Unknown fields are errors.** A field that the vocabulary does not list, at any level, is refused with
   `not a known field`. This is deliberate: a rule that relies on a field from a newer schema version, or that
   contains a misspelt field, fails loudly instead of being calculated without that field.
3. **All errors are reported together**, up to 100, so that a rule author can fix a file in one pass.
4. The **order of checks** is: size, JSON syntax, structure and values of every rule, and finally the uniqueness of
   each rule's identifier and version. Uniqueness is checked only when every rule is otherwise valid.

The validator is `validatePack` (an object already parsed) and `parsePack` (JSON text) in
`packages/engine/src/rule-schema.ts`. `validateRule` checks a single rule; its paths start with `rule` instead of
`pack.rules[i]`.

## Error format

Each error is one string:

```text
<path>: <requirement>
```

- **path** locates the offending value, starting at `pack`, with `.field` for object fields and `[i]` for list items
  (zero-based): `pack.rules[0].calculation.dayCount`. A uniqueness error names the list: `pack.rules`.
- **requirement** states what the value must be, in the vocabulary's words, and, for an enumeration, the value found:
  `one of act365, act360, 30/360 (not "act/366")`.

The result of validation is either `{ ok: true, value }` or `{ ok: false, errors: string[] }`. The add-on shows the
errors of an imported pack in its import dialog. The `validate-rules` command prints them one per line.

## Error kinds

Every example below is a file in [`examples/invalid/`](examples/invalid), and
[`expected-errors.json`](examples/invalid/expected-errors.json) records the exact errors. The test suite checks
that each file fails with exactly those errors.

| Kind | Example file | Error |
|---|---|---|
| File too large | — | `file: larger than 256000 characters` |
| JSON syntax error | `not-json.json` | `file: not JSON (<message from the JavaScript runtime>)` |
| Unsupported schema version | `unsupported-schema-version.json` | `pack.schemaVersion: 1 (this engine reads schema version 1 only)` |
| Unknown field | `unknown-field.json` | `pack.rules[0].script: not a known field` |
| Product field outside `product` (the 0.4 and 0.5 layout) | `product-field-at-top.json` | `pack.rules[0].terms: moved to pack.rules[0].product.terms` (one error per field) |
| Deposit-insurance limit in a rule (removed from the language) | — | `pack.rules[0].product.depositInsurance: removed: deposit-insurance limits are not part of a rule (the add-on sets them per currency)` |
| Missing required field | `missing-required-field.json` | `pack.rules[0].earlyWithdrawal: required` and `pack.rules[0].earlyWithdrawal: an object with a kind` |
| Wrong type | `wrong-type.json` | `pack.rules[0].tax.withheldPct: a number from 0 to 100` (the value was the string `"10"`) |
| Invalid enumeration value | `invalid-enum-value.json` | `pack.rules[0].calculation.dayCount: one of act365, act360, 30/360 (not "act/366")` |
| Value out of range | `out-of-range.json` | `pack.rules[0].tax.withheldPct: a number from 0 to 100` |
| Unsupported combination | `compounding-on-simple-interest.json` | `pack.rules[0].calculation.compounding: only for compound-interest` |
| Invalid date | `invalid-example-date.json` | `pack.rules[0].examples[0].start: a calendar date, YYYY-MM-DD` |
| Duplicate rule version | `duplicate-rule.json` | `pack.rules: example-simple@1 twice` |

A missing required field that also has a required shape can produce two errors, as the `earlyWithdrawal` example
shows: one for the absence and one for the shape.

### Invalid date ranges

The language has no explicit end date: a deposit's maturity date is always its start date plus a whole number of
months, so a maturity before the start cannot be written. The date checks are:

- every date MUST be a real calendar date (`2026-02-30` and `2026-13-01` are refused);
- `examples[].months` MUST be 1 to 600;
- an `examples[].asOf` before `start` is valid and means "before the deposit starts": accrued interest is then 0.

## Worked examples

Validation checks that examples are well-formed; it does not calculate them. Calculating examples is a separate
check, `runExamples(rule)` in `packages/engine/src/examples.ts`, which returns one result per stated figure:

```text
{ rule: "vn-maturity@1", index: 0, figure: "expectedGross", expected: "5500001", actual: "5500000", ok: false }
```

Figures are compared as the strings the engine prints, so a figure MUST be written to the rule's rounding
(`"616.78"`, not `"616.780"`).

Where examples are run:

| Place | Effect of a wrong figure |
|---|---|
| `npm test` (built-in packs and documentation examples) | The test fails. |
| `npm run validate-rules -- <file>` | The command reports the figure and exits with status 1. |
| The add-on's import review | The pack is accepted, and the review shows how many figures do not match, so the user can decide. |
| The playground | The example is flagged as stale. |

## Validating a rule file

Prerequisite: the development setup in [setup](../development/setup.md).

```bash
npm run validate-rules -- path/to/pack.json
```

Expected result for a valid file:

```text
path/to/pack.json: valid (1 rule(s), 4/4 example figure(s) as written)
```

The command accepts several files. It exits with status 0 when every file is valid and every example figure matches,
1 when any check fails, and 2 when no file is given.

## Import and compatibility failures

The add-on's **Import** (Settings → Templates) reads a pack with `parsePack`:

- A pack that fails validation is refused with its errors. Nothing is added.
- A pack with `schemaVersion` other than 1 is refused. Schema version 1 is the only version; see
  [compatibility](compatibility.md#schema-versions).
- A valid pack is shown for review. The newest version of each rule becomes a template only when the user selects it
  and confirms.
