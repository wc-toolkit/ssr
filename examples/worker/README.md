# @wc-toolkit/wc-ssr-worker-example

A Cloudflare Worker that server-renders Web Components with `@wc-toolkit/wc-ssr-host`. Use it as a reference for running the renderer on edge runtimes, where WebAssembly must be precompiled.

## What it shows

- `src/index.js` creates the renderer once, as a promise, and reuses it for every request.
- The wasm module and the component bundle are imported through Wrangler rules (`CompiledWasm` and `Text`), not read from disk.
- `build-components.mjs` builds the component bundle and copies the wasm into `src/`.

## Run it

From the repository root:

```sh
pnpm build                                   # builds the wasm and host
pnpm -C examples/worker build:components     # writes src/components.txt and src/wc_ssr_wasm.wasm
pnpm -C examples/worker dev                  # wrangler dev --local --port 8787
```

Then open `http://localhost:8787/`.

## Notes

- `src/components.txt` and `src/wc_ssr_wasm.wasm` are build outputs. Regenerate them with `build:components`.
- The manifest is written inline in `src/index.js`. Keep its `tagName`s in step with the components.
