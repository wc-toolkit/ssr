# wc-ssr

Framework-agnostic Web Component SSR engine: Rust + QuickJS (`rquickjs`) compiled to
`wasm32-wasip1`, with a TypeScript host wrapper (planned).

## Layout

- `crates/wc-ssr-wasm` — WASI binary. Embeds the shim, evaluates a component bundle in QuickJS, and prints the element's shadow root HTML.
- `packages/ssr-shim` — TypeScript DOM shim (minimal tier) bundled as an IIFE and embedded into the binary. Provides `HTMLElement`, `customElements`, `attachShadow`, attribute reflection, `CSSStyleSheet`, and no-op event listeners.
- `examples/components.js` — sample Vanilla components.
- `scripts/run.mjs` — Node WASI runner.
- `tests/` — end-to-end tests that run the wasm module.

## Usage

Requires `brew install wasi-libc` (QuickJS's C code needs a WASI sysroot).

```sh
pnpm install
pnpm test          # builds the shim and wasm, then runs tests
```

Run the binary directly:

```sh
node --no-warnings scripts/run.mjs target/wasm32-wasip1/release/wc-ssr-wasm.wasm \
  my-counter '{"start":"3"}' < examples/components.js
# <p>count: 3</p>
```

Arguments: `<tag> [attributes-json] [props-json]`. The component bundle is read from stdin.

## Findings so far

- `rquickjs` 0.14 builds for `wasm32-wasip1` on macOS with `wasi-libc` installed.
- Release module is ~1.2 MB; a full run takes ~70 ms, including Node startup.
- pnpm 11 blocks esbuild's install script unless allowed (`allowBuilds` in `pnpm-workspace.yaml`). The shim is built with esbuild's JS API because the CLI shim failed under pnpm.

## Not yet covered

- Full tier (`linkedom` or similar) for imperative `document` calls.
- `lol_html` rewriting, the `x-ssr` manifest, and Declarative Shadow DOM injection in the page.
- Lit and FAST.
