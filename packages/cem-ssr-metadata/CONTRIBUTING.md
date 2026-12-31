# Contributing to @wc-toolkit/cem-ssr-metadata

This package writes an SSR manifest with rendering metadata for each custom element. It keeps that metadata out of the Custom Elements Manifest. It has two entry points that share one set of rules. Read the [package README](README.md) for what users see.

## Layout

- `src/rules.ts`: the shared classification rules. Everything about `framework`, `domComplexity`, `dependencies`, `needsLightDomChildren`, `needsAncestorStack`, and `staticStyles` lives here, including `inheritMetadata`, which merges a base class's metadata into a subclass's. It imports no TypeScript binding, so it works with either host.
- `src/analyzer.ts`: the Custom Elements Manifest Analyzer plugin (`.`). Its `analyzerHost` gives the rules the analyzer's TypeScript and a single file.
- `src/generator.ts`: the cem-generator plugin (`./generator`). Its `generatorHost` gives the rules TypeScript 7 nodes from `context.typescript`, the checker, and base classes resolved across files. `metadataOf` merges each class's base into its metadata (`baseClassOf` finds the base through the checker) and caches results per class, so a shared base is analyzed once. It keeps the SSR metadata on declarations only inside the pipeline, then strips it in `afterGenerate` after writing the SSR manifest.
- `src/index.ts`: the analyzer entry's public exports.
- `src/reduce.ts`: the SSR manifest format. `reduceDeclarations` builds it from entries, `reduceManifest` builds it from a manifest whose declarations carry SSR metadata, and `writeReducedManifest` writes it to `output` (default `./ssr-manifest.json`, `false` writes nothing).
- `src/analyzer.ts` writes the SSR manifest in `packageLinkPhase` and leaves the SSR metadata off the declarations.
- `src/types.ts`: the `SsrMetadata` shape and `SsrMetadataPluginOptions`. The `SsrMetadata` shape must match the renderer's manifest reader in `crates/ssr-wasm/src/manifest.rs`.
- `tests/analyze.test.ts`, `tests/plugin.test.ts`, `tests/reduce.test.ts`: vitest tests. `plugin.test.ts` reads the SSR manifest from a temp file and checks that the CEM has no SSR metadata. `tests/helpers.ts` parses source with the pinned TypeScript 5.
- `tests/generator.test.mjs` and `tests/fixtures/`: generator tests (node:test), run against the published cem-generator package. They write the SSR manifest to a temp directory.

## The host interface

The rules never import TypeScript. They read nodes through `Host` (see `src/rules.ts`):

- `ts`: the binding's `isX` predicates and `SyntaxKind`.
- `text`, `children`, `decorators`, `sourceFile`: node access.
- `baseNames(cls)`: the names of the base classes, nearest first. The analyzer host reads its own heritage clause. The generator host walks the chain with the checker.
- `jsDocTags(node)`: JSDoc tags, including the custom `@ssr <mode>` override. The analyzer host uses its TypeScript binding; the generator host uses `getJSDocInfo` from cem-generator.

A change in a rule goes in `rules.ts`, once. A change that needs the host to behave differently goes in the host, and should be a method on `Host`, not a branch in the rules.

## TypeScript versions and linked packages

- **Generator entry: no compile-time TypeScript.** It takes the TypeScript 7.1 API from `context.typescript` and the checker from `context.checker`, so the package doesn't pin TypeScript. The generator tests run against the published `@wc-toolkit/cem-generator` and `@wc-toolkit/cem-generator-utils` devDependencies from npm.
- **Peer ranges** are `^1.0.0` for `@wc-toolkit/cem-generator` and `@wc-toolkit/cem-generator-utils`, the major release line that supports this entry. Keep the devDependencies on the latest published 1.x release.
- **Analyzer entry: no compile-time TypeScript.** At runtime the analyzer passes its own TypeScript, which is 5.4.5 in the CEM analyzer this repo uses.
- **Tests parse with TypeScript 5.4.5** (`typescript5` alias). `SyntaxKind` numbers change between TypeScript minor versions, so the alias is pinned to the version the analyzer runs, not `^5`.

## Rules

- Inheritance is generator-only. A subclass takes its base's `staticStyles` (unless it declares its own), `client-only` and ancestor needs, light DOM needs, and dependencies. The analyzer entry classifies a subclass from its own body. Changing what merges, or adding the same merge to the analyzer, needs a test and a README update.
- A class-level `@ssr <mode>` tag overrides detection for `minimal`, `full`, or `client-only`. In the generator entry it also overrides inherited mode; unknown values are ignored. Tests live in `tests/analyze.test.ts` and `tests/generator.test.mjs`.
- A browser API is `client-only` unless it is guarded. A false `client-only` leaves a component unrendered, so when the code is unclear, prefer `full` and add a test that shows the case. `ResizeObserver`, `IntersectionObserver`, `localStorage`, `sessionStorage`, and `requestAnimationFrame` are stubbed in the shim, so their use is not `client-only`.
- Keep the guard forms in one place (`isGuarded`, `isFeatureGuard`, `isServerGuard` in `rules.ts`). A new guard form needs a positive test and a negative test.
- The `typeof` operand is a feature test, not a use. Do not count it as a use.
- Read only the lifecycle methods the renderer runs (constructor, `connectedCallback`, `willUpdate`, `render`). Changing that scope changes which components are `client-only`, so it needs a test and a README note.
- Keep `PLUGIN_NAME` in `analyzer.ts` as it is. Existing manifest configs refer to the plugin by that name.
- Do not add framework-specific rendering logic here. The package reports metadata; the renderer decides how to render.

## Checks

```sh
pnpm -C packages/cem-ssr-metadata test        # build, analyzer tests (vitest), generator tests (node:test)
pnpm -C packages/cem-ssr-metadata typecheck
```

From the repository root, `pnpm test` runs the analyzer tests and the rest of the suite. For a change that affects real components, run `scripts/experiments/classifier-pilot.mjs` (every `client-only` result must be explained), `classifier-parity.mjs`, and `real-library-pilot.mjs`. Their last recorded results: 70 components with 0 `client-only` and 0 misses; parity 35 of 70 match; real-library 8 of 8 match.

## Documentation

If a rule changes, update the [classification reference](../../docs/manifest-classification.md) so it matches `src/rules.ts`, and keep the package README's summary links current.
