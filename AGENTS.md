# AGENTS.md

pnpm monorepo: Rust/QuickJS renderer (wasm), TypeScript host, DOM shim, CEM metadata plugin. Details live in `CONTRIBUTING.md` (root and per package).

## Start here

1. Route the task with the table below. Read only that package's `README.md` and `CONTRIBUTING.md`.
2. Read `../CONTEXT.md` only if the task uses domain terms you don't know.
3. Search only the owning package and its imports. Skip `node_modules`, `target`, `dist`, `.wrangler`, `tmp`.

## Route by task

| Task                                                | Package                                         | Check                                                                         |
| --------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| Renderer, rewriting, manifest, QuickJS              | `crates/wc-ssr-wasm`                            | `cargo test -p wc-ssr-wasm` (compile check)                                   |
| Browser globals, DOM, lifecycle, custom elements    | `packages/wc-ssr/shim/src`                         | `pnpm build` (rebuilds the wasm, which embeds the shim), then `pnpm test`     |
| Public API, middleware, hydration script, wasm path | `packages/wc-ssr`                          | `pnpm -C packages/wc-ssr typecheck`, then `node --test tests/*.test.mjs` |
| `x-ssr` classification rules                        | `packages/cem-ssr-metadata/src/rules.ts`        | `pnpm -C packages/cem-ssr-metadata test`                                      |
| Analyzer plugin host (`.`)                          | `packages/cem-ssr-metadata/src/analyzer.ts`     | `pnpm -C packages/cem-ssr-metadata test`                                      |
| Generator plugin host (`./generator`)               | `packages/cem-ssr-metadata/src/generator.ts`    | `pnpm -C packages/cem-ssr-metadata test`                                      |
| Benchmarks                                          | `packages/ssr-comparison`, `scripts/bench*.mjs` | `pnpm -C packages/ssr-comparison bench`                                       |
| Examples (astro, worker, stencil, eleventy, nuxt, react-router, tanstack-start, solid-start, analog, sveltekit, nextjs, elements) | `examples/*` | `pnpm build:examples` and the `build:<name>` script for the example, then `pnpm test` |

Full suite: `pnpm test` (builds first, takes minutes). Prefer the single-package check, then run `pnpm test` once before handing off.

Lint: `vp lint` (Vite+ / Oxlint, config in root `vite.config.ts`). It must exit 0. Warnings are allowed. Formatting is not enforced (`vp fmt --check` flags existing files), so don't reformat files you aren't changing.

## Rules

- Framework-agnostic engine. No per-framework branches in the renderer, host, or shim. Fix a framework gap with a generic DOM or custom-element behavior, plus a regression test. Shim fixes need a test that fails without the fix.
- Public API: additions only (optional fields or new types). A behavior change needs a test and a README update.
- Never edit generated output: `dist/`, `target/`, `.wrangler/`, `node_modules/`, `tmp/`, `.changeset` release output, or `custom-elements.json`. Edit source and rebuild.
- Never modify Web Awesome or Charm UX checkouts. Probes read them in memory.
- pnpm only. Don't add `package-lock.json` or `yarn.lock`.
- After adding or renaming a package, run `pnpm install`.
- `cem-ssr-metadata` classification lives in `rules.ts` only. `analyzer.ts` and `generator.ts` are hosts. Don't copy rules into a host.
- Don't switch the `link:` devDependencies in `packages/cem-ssr-metadata/package.json` to published versions until cem-generator ships on TypeScript 7.
- Pinned on purpose: `typescript` 7.1.0-beta (generator entry), `typescript5` alias at exactly 5.4.5 (analyzer tests; `SyntaxKind` changes between minors). Don't change them to `^`.

## Gotchas

- macOS `sed` needs `sed -i ''`.
- zsh doesn't word-split variables. Pass file lists through `xargs` or write them out, not `$FILES`.
- Chain build steps with `&&`. A failed build can leave a stale wasm or dist that passes tests incorrectly.
- Experiments in `scripts/experiments/` need Chrome (`CHROME_PATH` overrides the default) and the sibling checkouts. They are not part of `pnpm test`.
- The `wrangler.toml` Worker name and the `PLUGIN_NAME` analyzer identifier are deliberately not renamed.
- Vite+ (`vite-plus`) is the workspace toolchain. Test files import from `vite-plus/test`, and `vite.config.ts` lives at the root.
- The `vite` alias override lives in `pnpm-workspace.yaml` (`overrides`), not in `package.json`. pnpm ignores the `pnpm` field. `vp migrate` may write it there again, so move it back.
- Run `vp migrate` with `--no-agent --no-editor --no-hooks`. Otherwise it overwrites this file and adds hooks.

## Handoff

Report in the final message:

- files changed, by package
- checks run and their results (exact command and pass/fail counts)
- anything not run, and generated files left stale
