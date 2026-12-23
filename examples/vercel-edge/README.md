# @wc-toolkit/ssr-vercel-edge-example

A Vercel Edge Function that server-renders Web Components with `@wc-toolkit/ssr`. Use it as a reference for running the renderer on Vercel's Edge runtime, where WebAssembly must be precompiled.

## What it shows

- `api/index.js` sets `runtime: "edge"`, creates the renderer once as a promise, and reuses it for every request.
- The wasm module is imported with the `?module` suffix, so Vercel passes a precompiled `WebAssembly.Module`.
- `build-components.mjs` builds the component bundle into `lib/components.js` and copies the wasm into `lib/`.

## Run it

From the repository root:

```sh
pnpm build                                   # builds the wasm and host
pnpm -C examples/vercel-edge build:components # writes lib/components.js and lib/ssr_wasm.wasm
pnpm -C examples/vercel-edge dev              # vercel dev
```

Then open `http://localhost:3000/api`. The first `vercel dev` run asks you to log in and link a project.

## Notes

- `lib/components.js` and `lib/ssr_wasm.wasm` are build outputs. Regenerate them with `build:components`.
- The manifest is written inline in `api/index.js`. Keep its `tagName`s in step with the components.
- Vercel limits gzipped function code to 1 MB on Hobby and 2 MB on Pro. The renderer's wasm is about 0.78 MB gzipped with the size-focused release profile in `Cargo.toml` and the empty CSS stub in the full shim, so it fits Hobby. The component bundle and handler add a few KB more.
- `tests/vercel-edge.test.mjs` bundles the handler with esbuild using edge conditions and runs it in Node. It doesn't run `vercel build` or deploy.
