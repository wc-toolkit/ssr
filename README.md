# wc-ssr

Framework-agnostic Web Component SSR engine: Rust + QuickJS (`rquickjs`) compiled to
`wasm32-wasip1`, with a TypeScript host wrapper (planned).

## Status: feasibility spike

- `crates/wc-ssr-wasm` — WASI binary that evaluates a JS script in QuickJS (stdin → stdout).
- `spike.js` — a Vanilla custom element rendered to Declarative Shadow DOM.
- `scripts/run-spike.mjs` — Node WASI runner.

### Run

Requires `brew install wasi-libc` (QuickJS's C code needs a WASI sysroot).

```sh
cargo build -p wc-ssr-wasm --target wasm32-wasip1 --release
node --no-warnings scripts/run-spike.mjs target/wasm32-wasip1/release/wc-ssr-wasm.wasm < spike.js
```

Expected output:

```
<my-counter><template shadowrootmode="open"><p>count: 3</p></template></my-counter>
```

### Findings

- `rquickjs` 0.14 builds for `wasm32-wasip1` on macOS with `wasi-libc` installed.
- Release module is ~1.2 MB; a full run (Node startup included) takes ~70 ms.
- Not yet covered: `lol_html`, the `x-ssr` manifest, the shim tiers, Lit/FAST.
