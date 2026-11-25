# Contributing to @wc-toolkit/cem-plugin-ssr-metadata

This plugin sets `x-ssr` metadata on each custom element in a Custom Elements Manifest. The renderer uses that metadata to choose rendering tiers and dependencies. Read the [package README](README.md) for the rules a user sees.

## Layout

- `src/plugin.ts`: the plugin entry point and the `PLUGIN_NAME` identifier. Keep `PLUGIN_NAME` as it is: existing manifest configs refer to the plugin by that name.
- `src/analyze.ts`: the classification rules (`framework`, `domComplexity`, `dependencies`, `needsLightDomChildren`, `needsAncestorStack`, `staticStyles`).
- `src/types.ts`: the `SsrMetadata` shape. It must match the renderer's manifest reader in `crates/wc-ssr-wasm/src/manifest.rs`.
- `src/index.ts`: the public export.
- `tests/analyze.test.ts`: unit tests for each rule, using `tests/helpers.ts`.
- `tests/plugin.test.ts`: the plugin end to end through the Custom Elements Manifest analyzer.

## Two ports of the same rules

The analyzer in this package works on one file at a time. The `cem-generator` repository's `packages/ssr-metadata` is a port of the same rules that also follows inheritance across files. Lit components usually inherit from a base class in another file, so this package can misclassify them. The generator is the reliable source for library code.

When you change a rule here, make the same change in `cem-generator/packages/ssr-metadata/src/analyze.ts`, and add a matching test in that package's `tests/`. Keep the two ports' tests in step. The rules are:

- the guard forms (`typeof window`, `typeof <API>`, `isServer`, `!isServer`) and where they apply
- the `typeof` operand is a feature test, not a use of the API
- the lifecycle scope and the `client-only` APIs list

## Rules

- A browser API is `client-only` unless it is guarded. A false `client-only` makes a component unrendered, so err toward `full` when the code is unclear, and write a test that shows the case.
- Do not add framework-specific rendering logic to the renderer through this plugin. The plugin only reports metadata. Framework detection belongs here, in `framework`.
- Read only the lifecycle methods the renderer runs (constructor, `connectedCallback`, `willUpdate`, `render`). Changing the scope changes which components are `client-only`, so it needs a test and a note in the README.
- Keep the plugin working with the CEM analyzer's public API. Don't depend on analyzer internals.

## Checks

```sh
pnpm -C packages/cem-plugin-ssr-metadata test       # vitest
pnpm -C packages/cem-plugin-ssr-metadata typecheck
```

From the repository root, `pnpm test` runs both and the rest of the suite. After a rule change, also run the generator's tests:

```sh
cd ../cem-generator && npx tsc -b packages/ssr-metadata --force && cd packages/ssr-metadata && node --test tests/*.test.mjs
```

For a change that affects real components, run `scripts/experiments/classifier-pilot.mjs` (Web Awesome, all `client-only` results must be explained) and the real-library pilot.

## Documentation

If a rule changes, update the rules section of the [package README](README.md) so it matches `src/analyze.ts`.
