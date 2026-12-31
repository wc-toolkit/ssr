# AGENTS.md

pnpm monorepo: Rust/QuickJS renderer (wasm), TypeScript host, DOM shim, CEM metadata plugin. Details live in `CONTRIBUTING.md` (root and per package).

## Start here

1. Route the task with the table below. Read only that package's `README.md` and `CONTRIBUTING.md`.
2. Search only the owning package and its imports. Skip `node_modules`, `target`, `dist`, `.wrangler`, `tmp`.

## Setup

- Node 24+ and pnpm 12 (see `engines` and `packageManager` in `package.json`). Then `pnpm install`.
- The wasm build needs Rust with the `wasm32-wasip1` target and `wasi-libc`. On macOS, `brew install wasi-libc`. On Linux, install it from your package manager. Without it, `pnpm build:wasm` fails.
- Build order: `pnpm build:wasm` before the host (`copy-wasm.mjs` reads the wasm from `target/`).

## Route by task

| Task                                                | Package                                         | Check                                                                         |
| --------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| Renderer, rewriting, manifest, QuickJS              | `crates/ssr-wasm`                            | `cargo test -p ssr-wasm` (compile check)                                   |
| Browser globals, DOM, lifecycle, custom elements    | `packages/ssr-shim/src`                         | `pnpm build` (rebuilds the wasm, which embeds the shim), then `pnpm test`     |
| Public API, middleware, hydration script, wasm path | `packages/ssr`                          | `pnpm -C packages/ssr typecheck` (covers `src/` and `test/`), then `node --test tests/*.test.mjs` |
| SSR metadata classification rules                   | `packages/cem-ssr-metadata/src/rules.ts`        | `pnpm -C packages/cem-ssr-metadata test`                                      |
| Analyzer plugin host (`.`)                          | `packages/cem-ssr-metadata/src/analyzer.ts`     | `pnpm -C packages/cem-ssr-metadata test`                                      |
| Generator plugin host (`./generator`)               | `packages/cem-ssr-metadata/src/generator.ts`    | `pnpm -C packages/cem-ssr-metadata test`                                      |
| Wasm ABI (`wc_alloc`, `wc_free`, `wc_load_manifest`, `wc_load_artifact`, `wc_compile_artifact`, `wc_render`) or render reply shape | `crates/ssr-wasm` and `packages/ssr/src` | Change both sides together. Cover in `tests/api.test.mjs`, then `pnpm test` |
| Manifest contract (SSR metadata fields)                  | `packages/cem-ssr-metadata/src/types.ts`, `crates/ssr-wasm/src/manifest.rs` | Change both. Cover in `tests/manifest-render.test.mjs`, then `pnpm test`     |
| Benchmarks (temporary, see Docs)                    | `packages/ssr-comparison`, `scripts/bench*.mjs` | `pnpm -C packages/ssr-comparison bench`                                       |
| Examples (all `examples/*` apps, `elements`, and `ui-components`) | `examples/*` | `pnpm build:examples` and the `build:<name>` script for the example, then `pnpm test` |

Full suite: `pnpm test` (builds first, takes minutes). Prefer the single-package check, then run `pnpm test` once before handing off.

Optional runtime checks: `pnpm validate:examples` (after `pnpm build`, needs headless Chrome) and `pnpm smoke:runtimes` (needs Bun and Deno on PATH).

Lint: `vp lint` (Vite+ / Oxlint, config in root `vite.config.ts`). It must exit 0. Warnings are allowed. Formatting is not enforced (`vp fmt --check` flags existing files), so don't reformat files you aren't changing.

## Rules

- Framework-agnostic engine. No per-framework branches in the renderer, host, or shim. Fix a framework gap with a generic DOM or custom-element behavior, plus a regression test. Shim fixes need a test that fails without the fix.
- Public API: additions only (optional fields or new types). A behavior change needs a test and a README update.
- Never edit generated output: `dist/`, `target/`, `.wrangler/`, `node_modules/`, `tmp/`, `.changeset` release output, `custom-elements.json`, or `ssr-manifest.json` (except the hand-written `examples/ui-components/ssr-manifest.json`). Edit source and rebuild. `.gitignore` lists all generated paths. The ones that surprise: `examples/manifest/` (exists only after a build), `examples/*/public/components.js`, `examples/tanstack-start/src/routeTree.gen.ts`, `examples/worker/.wrangler/`, and `crates/ssr-wasm/precompiled/*.qjsc`.
- Public API or behavior change: add a changeset, `.changeset/<name>.md`, with the package name and `minor` or `patch`. Write it, but don't commit it.
- Keep docs in step with the code. When a change alters behavior, setup, commands, layout, or a documented decision, update the affected `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, and `docs/` files in the same change. Don't leave a doc describing the old behavior.
- Never modify Web Awesome or Charm UX checkouts. Probes read them in memory.
- pnpm only. Don't add `package-lock.json` or `yarn.lock`.
- After adding or renaming a package, run `pnpm install`.
- `cem-ssr-metadata` classification lives in `rules.ts` only. `analyzer.ts` and `generator.ts` are hosts. Don't copy rules into a host.
- Keep the `@wc-toolkit/cem-generator` devDependencies on published npm versions; don't reintroduce `link:` entries.
- Pinned on purpose: `typescript5` alias at exactly 5.4.5 (analyzer tests; `SyntaxKind` changes between minors). Don't change it to `^`.

## Gotchas

- macOS `sed` needs `sed -i ''`.
- zsh doesn't word-split variables. Pass file lists through `xargs` or write them out, not `$FILES`.
- Chain build steps with `&&`. A failed build can leave a stale wasm or dist that passes tests incorrectly.
- `crates/ssr-wasm/precompiled/*.qjsc` is built from the shim. Rebuild with `pnpm build:wasm` after any shim change. An empty `.qjsc` (the placeholder `build.rs` writes when the file is missing) makes the engine compile the shim from source, which can hide a stale build.
- Experiments in `scripts/experiments/` need Chrome (`CHROME_PATH` overrides the default) and the Web Awesome and Charm UX checkouts (`WEBAWESOME` and `CHARM_CORE`). They are not part of `pnpm test`.
- The `PLUGIN_NAME` analyzer identifier is deliberately not renamed.
- Vite+ (`vite-plus`) is the workspace toolchain. `packages/cem-ssr-metadata` tests import from `vite-plus/test`. The root `tests/` suite uses `node:test`. `vite.config.ts` lives at the root.
- The `vite` alias override lives in `pnpm-workspace.yaml` (`overrides`), not in `package.json`. pnpm ignores the `pnpm` field. `vp migrate` may write it there again, so move it back.
- Run `vp migrate` with `--no-agent --no-editor --no-hooks`. Otherwise it overwrites this file and adds hooks.

## Docs

Read the relevant doc before you change its area. Each is a few minutes of reading.

- `CONTRIBUTING.md` (root and per package): setup, layout, and rules for each package.
- `EXPLAINER.md`: design, render pipeline, and tier selection.
- `docs/agent-setup.md`: agent-oriented workflow for adding SSR to an existing app.
- `docs/component-bundles.md`: CLI, bundler plugins, artifacts, and diagnostics.
- `docs/library-presets.md`: batteries-included SSR entries for component libraries.
- `docs/manifest-classification.md`: detailed rules used to generate SSR metadata.
- `docs/frameworks.md`: framework and component-library setup guides.
- `docs/engine.md`: how the renderer works, for debugging render output.
- `docs/ssr-comparison.md`: what ssr, Lit SSR, FAST, WebUI, and Stencil do differently.
- `docs/cem-capabilities.md`: prototype for CEM-guided capability selection.
- `docs/classifier-pilot.md` and `docs/real-library-pilot.md`: classifier results against Web Awesome and Charm UX. Add a doc here when a probe result changes a decision.
- `docs/performance-plan.md` and `docs/performance-results.md`: performance goals, and what changed and why.
- `BENCHMARKS.md` and `packages/ssr-comparison/COMPARISON.md`: generated benchmark results. Both are temporary and will be removed at the 1.0 release, so don't invest in improving them.

## Handoff

Report in the final message:

- files changed, by package
- checks run and their results (exact command and pass/fail counts)
- anything not run, and generated files left stale
