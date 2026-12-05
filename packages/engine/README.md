# @fructus/engine

The interest engine of [Fructus](../../README.md): pure TypeScript functions that calculate interest on fixed-term
deposits with exact decimal arithmetic, and the rule language that describes how a deposit earns interest. The engine
has no user interface, storage, clock, network access or host application. Its only dependency is
[decimal.js](https://github.com/MikeMcl/decimal.js).

The package is private: it is consumed as TypeScript source by the Wealthfolio add-on and the playground in this
repository, and is not published to npm.

```ts
import { calculate, findRule, rulesOfDefinition } from '@fructus/engine';

const rules = rulesOfDefinition(findRule('vn-maturity', 1)!);
const c = calculate({ id: 'd1', principal: '100000000', ratePct: '5.5', start: '2026-06-01', months: 12, currency: 'VND' }, rules, '2026-12-05');
c.accrued.gross.toString(); // "2817808": accrued interest, a projection, not money received
c.expected.net.toString();  // "5500000": expected interest for the whole term, after tax
```

Documentation:

- [Calculation engine](../../docs/architecture/calculation-engine.md): modules, public functions, errors.
- [Rule language specification](../../docs/dsl/specification.md): every calculation, with formulas.
- [Built-in rule packs](rules/): one file per country, plus `generic.json`.

```bash
npm test -w @fructus/engine        # the engine's tests
npm run validate-rules -- packages/engine/rules/vn.json   # from the repository root
```
