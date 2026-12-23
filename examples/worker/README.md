# @wc-toolkit/ssr-worker-example

A Cloudflare Worker that server-renders Web Components with `@wc-toolkit/ssr`. Use it as a reference for running the renderer on edge runtimes, where WebAssembly must be precompiled.

## What it shows

- `src/index.js` uses the edge preset from `@wc-toolkit/ssr-example-ui/ssr-edge`, which holds the components and manifest. The preset creates the renderer once and reuses it for every request.
- The wasm module and the component bundle are imported through Wrangler rules (`CompiledWasm` and `Text`), not read from disk.
- `build-components.mjs` bundles `examples/ui-components/index.js` and copies the wasm into `src/`.

## Run it

From the repository root:

```sh
pnpm build                                   # builds the wasm and host
pnpm -C examples/worker build:components     # writes src/components.txt and src/ssr_wasm.wasm
pnpm -C examples/worker dev                  # wrangler dev --local --port 8787
```

Then open `http://localhost:8787/`.

## Notes

- `src/components.txt` and `src/ssr_wasm.wasm` are build outputs. Regenerate them with `build:components`.
- The manifest lives in `examples/ui-components/ssr-manifest.json`. Keep it in step with `examples/ui-components/index.js`.
