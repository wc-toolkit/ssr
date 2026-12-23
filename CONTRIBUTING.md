# Contributing to ssr

ssr is a pnpm monorepo with a Rust crate. It renders Web Components to Declarative Shadow DOM with a QuickJS engine compiled to WebAssembly, and a TypeScript host. This file covers the whole repository. Each package has its own `CONTRIBUTING.md` with the details for that package.

## Packages

| Path                                                                      | Package                         | Purpose                                                                                                 |
| ------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `crates/ssr-wasm`                                                      | Rust crate (not on npm)         | The renderer: QuickJS engine, manifest reader, rewriting, and the wasm exports.                         |
| `packages/ssr`                                                    | `@wc-toolkit/ssr`            | Public host API, middleware, wasm path. [Guide](packages/ssr/CONTRIBUTING.md)                   |
| `packages/ssr-shim`                                                          | `@wc-toolkit/ssr-shim`      | Browser-API shim embedded in the wasm module. Private. [Guide](packages/ssr-shim/CONTRIBUTING.md)          |
| `packages/cem-ssr-metadata`                                               | `@wc-toolkit/cem-ssr-metadata`  | Analyzer and cem-generator plugins that write the SSR manifest with `x-ssr`. [Guide](packages/cem-ssr-metadata/CONTRIBUTING.md) |
| `packages/ssr-comparison`                                                 | `@wc-toolkit/ssr-comparison` | Benchmark against Lit SSR and FAST SSR. Not published. [Guide](packages/ssr-comparison/CONTRIBUTING.md) |
| `examples/astro-app`, `examples/worker`, `examples/vercel-edge`, `examples/aws-lambda`, `examples/stencil` | `@wc-toolkit/ssr-*-example`  | Integration examples, tested end to end.                                                                |
| `examples/lit`, `examples/fast`, `examples/lwc`, `examples/components.js` | (no package)                    | Component fixtures used by the tests.                                                                   |
| `scripts/`                                                                | (no package)                    | Build, bench, smoke, and experiment scripts.                                                            |
| `tests/`                                                                  | (no package)                    | End-to-end tests that run the shipped wasm through the host.                                            |

Naming: npm packages live under the `@wc-toolkit` scope. The renderer host is `@wc-toolkit/ssr`. Other packages use a `ssr-` prefix, except the analyzer plugin, which is named for what it does. Do not add unscoped npm names.

## Setup

- Node 24 or later, pnpm 12 (the lockfile is pnpm's).
- Rust with the `wasm32-wasip1` target, and `wasi-libc` (`brew install wasi-libc`).
- Google Chrome at `/Applications/Google Chrome.app`, or set `CHROME_PATH`. Browser tests skip without it.
- Optional, for the runtime smoke test: Bun and Deno.
- Optional, for the Web Awesome and Charm probes: local checkouts. Paths can be overridden with `WEBAWESOME` and `CHARM_CORE`. The probes read these libraries and never write to them.

```sh
pnpm install
pnpm build    # shims, examples, wasm, host, astro, worker
pnpm test     # build, host typecheck, tests/, analyzer plugin tests
cargo test -p ssr-wasm
```

`pnpm test` is the full check for a change that touches more than one package. For a single-package change, run that package's checks first (see its guide), then `pnpm test` before you open the change.

## Rules

- Keep the engine framework-agnostic. Do not add per-framework code paths to the renderer or the host. A framework-specific difference is fixed by a generic DOM or custom-element behavior in the shim, with a regression test.
- Keep the public API stable. Additions must be optional or on new types. Behavior changes need a test and a line in the relevant README.
- Treat generated files as output: `dist/`, `target/`, `.astro/`, `.wrangler/`, `node_modules/`, `custom-elements.json`, `ssr-manifest.json`, and `tmp/`. The examples read `examples/manifest/ssr-manifest.json` and the hand-written `examples/ui-components/ssr-manifest.json`. Change the source, then rebuild.
- Do not modify libraries you measure against (Web Awesome, Charm UX). Bundle them in memory from their checkouts.
- Use the workspace's package manager. Don't add `package-lock.json` or `yarn.lock`.
- After renaming or adding a package, run `pnpm install` so `pnpm-lock.yaml` and the workspace links update.
- Keep changes small and in the package that owns the behavior. Read the package's guide before you edit it.

## Changes that cross packages

- **Manifest contract**: `packages/cem-ssr-metadata/src/types.ts` and `crates/ssr-wasm/src/manifest.rs` must agree. Change both, and cover the change in `tests/manifest-render.test.mjs`.
- **Analyzer rules**: the plugin here and the `cem-generator` port (`cem-generator/packages/ssr-metadata`) must stay in step. See the plugin's guide.
- **Shim and host ABI**: the host's wasm exports and the reply shape are shared with the Rust side. See the host's guide.

## Performance and experiments

- `scripts/bench.mjs` regenerates `BENCHMARKS.md`. Run it in fresh processes and record the machine. See `docs/performance-plan.md` and `docs/performance-results.md`.
- `scripts/experiments/` holds pilot probes. They are not part of `pnpm test`. The classifier and parity probes are documented in `docs/classifier-pilot.md`, and the card probe in `docs/real-library-pilot.md`. Add a document to `docs/` when a probe's result changes a decision.

## Commits and reviews

- Name the behavior a change provides, not the file it touches.
- A bug fix includes a test that fails without the fix.
- Mention in the change description what you checked, and what you did not check (for example, a runtime you did not test).
