# Contributing to @wc-toolkit/ssr

This package is the host side of the renderer: the loader that instantiates the wasm module, encodes render requests, and decodes replies. It also ships the framework middleware and the hydration script. Read the [package README](README.md) for the public API.

## Layout

- `src/index.ts`: `createSsr`, the `Ssr` and `ProfiledSsr` types, `SsrError`.
- `crates/ssr-wasm/src/limits.rs` (Rust side of the `limits` option): the time and memory limits, enforced by QuickJS. The defaults are set in `src/index.ts`.
- `src/wasi.ts`: the WASI imports the module needs. The host provides its own, so it has no dependencies.
- `src/build.ts`: `buildArtifact`, the Node build helper for artifacts. Exported as `./build`, and it's Node only because it reads and writes files.
- `compileComponents` and the `artifact` option are in `src/index.ts`. The artifact format (a header with the wasm build fingerprint, then bytecode) is in `crates/ssr-wasm/src/engine.rs`.
- `src/middleware.ts`: `renderResponse`, and the shape-specific helpers (`solidStartMiddleware`, `nitroRenderHook`, `eleventyTransform`). Framework hooks use `renderResponse` directly; the recipes live in the framework guide. Exported as `./middleware`.
- `src/hydration.ts`: `clearServerShadowRootsScript`.
- `scripts/copy-wasm.mjs`: copies the built module into `dist/`. Exported as `./wasm`.
- `test/api-compat.ts`: a compile-only check of the public types, run by `typecheck`.

## Setup

- Node 24 or later and pnpm 12.
- Rust with the `wasm32-wasip1` target, and `wasi-libc` (`brew install wasi-libc`). The renderer's wasm module must exist before this package builds.
- Google Chrome for the browser tests in the repository's `tests/browser.test.mjs`.

## Build and check

Run from the repository root:

```sh
pnpm build:wasm                  # two cargo passes, with the shim bytecode in between (see below)
pnpm -C packages/ssr build      # tsc, then copies the wasm to dist/
pnpm -C packages/ssr typecheck  # source and test/api-compat.ts
pnpm smoke:runtimes              # the host on Node, Bun, and Deno
pnpm test                        # full suite; runs the typecheck and the tests in tests/
```

Build the wasm before the host. `copy-wasm.mjs` reads it from `target/` and fails if it is missing.

`pnpm build:wasm` (`scripts/build-wasm.mjs`) builds the module in two passes:

1. Build the module. Its `wc_compile_shim` export compiles the shim to QuickJS bytecode.
2. `scripts/shim-bytecode.mjs` runs that export and writes `crates/ssr-wasm/precompiled/shim-{minimal,full}.qjsc`. Then the module is built again with those bytes embedded.

The `.qjsc` files are generated and git-ignored. `build.rs` creates empty placeholders when they are missing, and an empty file makes the engine compile the shim from source. Rebuild the wasm after any shim change, since the embedded bytecode must match the shim source. `tests/precompiled.test.mjs` checks that it does.

## Rules

- Keep the host dependency-free. It runs on edge runtimes, so it cannot assume Node APIs. Use only standard web APIs and `WebAssembly`.
- Keep the public API stable. Add optional fields or new exports. Changing an existing signature is a breaking change.
- If you change the wasm ABI (`wc_alloc`, `wc_free`, `wc_load_manifest`, `wc_load_artifact`, `wc_compile_artifact`, `wc_render`) or the render reply shape, change the Rust side and the host together, and cover both in `tests/api.test.mjs`.
- The manifest is loaded once per instance with `wc_load_manifest`, at `createSsr`. Renders don't send it. Keep the manifest map a `BTreeMap`: `createSsr` runs at module scope on workerd, which forbids the `random_get` a `HashMap` uses.
- Resolve the wasm through `require.resolve` in examples. Do not add relative-path loading to the host.
- Middleware must keep working when a bundler inlines the package. Test it through the Astro and worker examples, not only in unit tests.
- Do not add runtime-specific code paths to `createSsr` without a test in `smoke:runtimes`.

## Tests

The host is tested through the shipped wasm, not with mocks:

- `tests/api.test.mjs`, `tests/render.test.mjs`, `tests/performance.test.mjs`: the public API and render behavior.
- `tests/middleware.test.mjs`, `tests/astro.test.mjs`, `tests/worker.test.mjs`: framework integrations.
- `scripts/smoke-host.mjs`: run by `pnpm smoke:runtimes` under each runtime.

When you fix a bug, add the failing case to the nearest of these files first.

## Documentation

If a public option, middleware, or hydration behavior changes, update the [package README](README.md) in the same change. The repository [README](../../README.md) has the engine-level notes and should match.
