# Contributing to @wc-toolkit/ssr-astro-example

This example checks that the renderer works inside an Astro server build and a static build. It is tested end to end by `tests/astro.test.mjs` (server) and `tests/astro-static.test.mjs` (static), which `pnpm test` runs. Read the [example README](README.md) first.

## Layout

- `astro.config.mjs`: `output: "server"` with the Node adapter in standalone mode.
- `astro.static.config.mjs`: `output: "static"`, no adapter. Used by `tests/astro-static.test.mjs`, which writes to a temp directory.
- `src/middleware.js`: creates the renderer and exports `onRequest`.
- `src/components/counter.js`: the component bundle, as source.
- `src/pages/index.astro`: the page under test.

## Rules

- Keep the example minimal. It exists to show integration, not features. Put renderer features in the host or shim, with tests in `tests/`.
- Import the wasm through `require.resolve("@wc-toolkit/ssr/wasm")`. A relative path breaks once the middleware is bundled (see the host README's wasm path section).
- Keep the manifest in step with the components. A component that is in the page must be declared in the manifest with the right `x-ssr`.
- Do not commit `dist/`, `.astro/`, or `node_modules/`.

## Checks

From the repository root:

```sh
pnpm build                   # includes build:astro
pnpm test                    # includes tests/astro.test.mjs
```

If you change the middleware, also check the page in a browser after `start` (the browser checks in `tests/browser.test.mjs` cover the shadow roots, not Astro's full page).
