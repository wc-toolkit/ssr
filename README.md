# wc-ssr

Framework-agnostic Web Component SSR engine: Rust + QuickJS (`rquickjs`) compiled to
`wasm32-wasip1`, with a TypeScript host wrapper (planned).

## Layout

- `crates/wc-ssr-wasm` — Rust library and wasm module.
  - `lib.rs`: `render_html(raw_html, manifest_json, component_bundle_js, state_json)`.
  - `rewrite.rs`: `lol_html` rewriting. Inserts `<template shadowrootmode="open">` after each rendered host's opening tag.
  - `manifest.rs`: parses the Custom Elements Manifest and its `x-ssr` metadata.
  - `engine.rs`: QuickJS runtime that evaluates the shim and component bundle.
  - `abi.rs`: wasm exports (`wc_alloc`, `wc_free`, `wc_render`) that take and return JSON.
- `packages/ssr-shim` — TypeScript DOM shim (minimal tier) bundled as an IIFE and embedded into the module.
- `examples/components.js` — Vanilla components used by the tests.
- `examples/lit/counter.js` — Lit component used by the Lit probe.
- `tests/` — end-to-end tests that call the wasm exports (`host.mjs` is a minimal loader).
- `scripts/probe-lit.mjs` — reproduces the Lit result below.

## Usage

Requires `brew install wasi-libc` (QuickJS's C code needs a WASI sysroot).

```sh
pnpm install
pnpm test          # builds the shim and wasm, then runs tests
pnpm probe:lit     # renders a Lit component through the minimal tier
```

## Rendering rules

- `domComplexity: "client-only"` — left untouched.
- `domComplexity: "minimal"` (default) — rendered with the shim.
- `domComplexity: "full"` — error: not implemented yet.
- `staticStyles` — emitted as `<style>` inside the shadow template, before the rendered content.
- `dependencies` — when non-empty, the component's shadow fragment is rendered again for nested custom elements. Components without dependencies are not recursed into.
- `needsAncestorStack` — when any component sets it, the rewriter tracks open ancestors and passes them to the component as `ssrContext.ancestors`.
- `needsLightDomChildren` — error: not implemented yet (`lol_html` cannot capture raw inner HTML).
- `state_json` is keyed by tag name: `{ "my-card": { "items": ["a"] } }` sets `items` on every `<my-card>`.
- Nesting depth is limited to 15.

## Findings

- `rquickjs` 0.14 builds for `wasm32-wasip1` on macOS with `wasi-libc` installed.
- The wasm module is about 2 MB. It has no `_start` or `_initialize`, so hosts call `wasi.initialize` and then the exports.
- Lit does not run on the minimal tier. Importing it fails with `document is not defined`. With a stubbed `document`, Lit loads but renders nothing: its update runs in a microtask and needs DOM node APIs such as `appendChild`, comment markers, and template cloning. Lit needs the full tier.
- `lol_html` cannot serialize a subtree, so `needsLightDomChildren` needs a different approach (for example, a DOM parser for those hosts).
- pnpm 11 blocks esbuild's install script unless allowed (`allowBuilds` in `pnpm-workspace.yaml`). The shim is built with esbuild's JS API because the CLI shim failed under pnpm.

## Not yet covered

- Full tier (`linkedom` or similar) for Lit and FAST.
- The host package (`packages/wc-ssr-host`) and framework middleware.
- `staticStyles` deduplication across instances. Shadow roots cannot share document styles, so each instance gets its own `<style>`.
