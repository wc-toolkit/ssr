# Contributing to @wc-toolkit/ssr-worker-example

This example checks the renderer on Cloudflare's `workerd` runtime. It is tested end to end by `tests/worker.test.mjs` and `scripts/bench-worker.mjs`. Read the [example README](README.md) first.

## Layout

- `src/index.js`: the Worker. Creates the renderer once and renders each request.
- `build-components.mjs`: bundles `examples/ui-components/index.js` into `src/components.txt` and copies the built wasm into `src/`.
- `wrangler.toml`: `CompiledWasm` and `Text` rules for the imports, and the compatibility date.

## Rules

- Create the renderer once per isolate and reuse the promise. Creating it per request makes every request pay the module compile.
- Pass the precompiled `WebAssembly.Module` (the Wrangler import). Workers cannot compile from bytes.
- Keep the Worker free of Node APIs. It runs on `workerd`.
- The `name` in `wrangler.toml` is a Wrangler name, not an npm name. Leave it as it is unless you rename the Worker deliberately.
- Do not commit the generated `src/components.txt` or `src/ssr_wasm.wasm`.

## Checks

From the repository root:

```sh
pnpm build                   # includes build:worker
pnpm test                    # includes tests/worker.test.mjs, which runs wrangler dev --local
```

For a runtime-cost change, run `node scripts/bench-worker.mjs` (the numbers in `BENCHMARKS.md`).
