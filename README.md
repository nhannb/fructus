# Fructus

Fructus is a Wealthfolio add-on for fixed-term deposits, built on a host-independent interest engine.

This repository is an npm workspace:

- `packages/engine`: `@fructus/engine`, the interest engine (pure TypeScript, no user interface or storage);
- `packages/wealthfolio`: the Wealthfolio add-on "Fructus Cash & Deposits".

Requires Node.js 22.18 or later.

```bash
npm install
npm run check   # type-check and test every package
npm run build   # build the add-on
```

License: MIT.
