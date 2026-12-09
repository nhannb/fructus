# Development setup

This page explains how to set up a development environment, build the add-on, and run it. [Testing](testing.md)
explains the test suite; [project structure](project-structure.md) lists the files.

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | 22.18 or later | The tests and scripts run TypeScript directly with Node's built-in type stripping, which is enabled by default from Node 22.18 (and from 23.6 on the 23 line). |
| npm | The version bundled with Node | npm workspaces. |
| Git | Any recent version | |
| Wealthfolio | 3.13.0 or later, optional | To run the add-on inside Wealthfolio. The preview page (below) needs no Wealthfolio. |

## Install

```bash
git clone https://github.com/nhannb/wealthfolio-fructus-addon.git
cd wealthfolio-fructus-addon
npm install
```

Expected result: `npm install` completes and creates `node_modules/` with the workspace packages linked.

## Check that everything works

```bash
npm run check
```

Expected result: type-checking of every package, the engine's and the add-on's tests, the host-stylesheet class check,
the playground build and the documentation link check all pass, ending with a line like
`check-docs: N internal links, 0 broken`.

## Commands

All commands run from the repository root.

| Command | What it does |
|---|---|
| `npm run check` | Type-check, test, build the playground, check documentation links. Run before every commit. |
| `npm test` | The tests of every workspace. |
| `npm run type-check` | `tsc --noEmit` in every workspace. This project's linter is the TypeScript compiler in strict mode with unused locals reported. |
| `npm run check:docs` | The documentation link check. |
| `npm run validate-rules -- <pack.json>…` | Validate rule pack files and run their examples ([validation](../dsl/validation.md#validating-a-rule-file)). |
| `npm run build` | Build the add-on to `packages/wealthfolio/dist/addon.js`. |
| `npm run bundle` | Build the add-on and package it as a zip (below). |
| `npm run preview` | Serve the add-on's page with a simulated Wealthfolio at http://localhost:5174 (or the port in `PORT`). |
| `npm run playground` | Serve the rule playground at http://localhost:5175. |
| `npm run screenshots` | Retake the documentation images in `docs/images/` from the running preview, with headless Chrome (below). |

## Run the add-on without Wealthfolio

`npm run preview` serves `packages/wealthfolio/dev/`: the add-on's real page, with React and the Wealthfolio UI kit
bundled in, and a simulated Wealthfolio API with sample accounts, terms and activities (`dev/preview.tsx`). Query
parameters change the sample: `?dark` for the dark theme, `?empty` for no data, `?fail` for storage that fails to
load.

## Retake the documentation images

Prerequisites: the preview is running (`npm run preview`), and Google Chrome is installed. Set `CHROME` to the browser's
executable when it is not at the macOS default.

1. Run `npm run screenshots`, or `npm run screenshots -- planner` for the shots whose name contains *planner*.
2. Check the images in `docs/images/`.

Expected result: one PNG per shot, at twice the screen's resolution. `scripts/screenshots.mjs` lists the shots: each
opens a view or dialog by clicking visible text, as a user would, then captures one element. The figures depend on
today's date, as in the add-on.

The preview needs Wealthfolio's stylesheet to look like Wealthfolio. On its first run, `dev/fetch-styles.sh`
downloads Wealthfolio's stylesheet source from GitHub (tag `v3.13.1`, or `WEALTHFOLIO_VERSION`) and compiles an
approximation into `dev/styles/`, which is not committed. This step needs an internet connection. For the exact
stylesheet, save `/assets/main-*.css` from a running Wealthfolio and run `bash dev/fetch-styles.sh <file>` in
`packages/wealthfolio`; the [host-stylesheet check](testing.md#host-stylesheet-check) then uses it too.

## Run the add-on inside Wealthfolio

1. Start Wealthfolio in developer mode.
2. Run `npm run dev:server -w wealthfolio-fructus-addon` (Wealthfolio's add-on development server). Wealthfolio loads the
   add-on from it and reloads on change.

## Build the add-on package

```bash
npm run bundle
```

Expected result: `packages/wealthfolio/dist/wealthfolio-fructus-addon-<version>.zip`, containing `manifest.json`,
`dist/addon.js`, `README.md` and `LICENSE`. Install it as described in
[installation](../getting-started/installation.md).
