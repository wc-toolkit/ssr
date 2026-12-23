# @wc-toolkit/ssr-astro-example

An Astro site that server-renders Web Components with `@wc-toolkit/ssr`. Use it as a reference for wiring the renderer into Astro.

## What it shows

- `src/middleware.js` creates one renderer at startup and exposes it with `astroMiddleware`. Every page response passes through it.
- `src/components/counter.js` is the component bundle, imported as text.
- `src/pages/index.astro` is a page that uses the component.
- `astro.static.config.mjs` is a static-output config, for a build with no server.

## Run it

From the repository root:

```sh
pnpm build                              # builds the wasm and host the example needs
pnpm -C examples/astro-app build
pnpm -C examples/astro-app start        # serves dist/server/entry.mjs
```

Then open the page at the address the Node adapter serves (set the port with `PORT`). The component's markup is in the HTML response, inside a declarative shadow root.

For a static build, run `pnpm -C examples/astro-app exec astro build --config astro.static.config.mjs`. The rendered `dist/index.html` already contains the declarative shadow roots, and no server is needed.

## Notes

- Resolve the wasm through the package (`@wc-toolkit/ssr/wasm`). See the [host README](../../packages/ssr/README.md#wasm-path).
- The component bundle is imported with `?raw`, so Astro bundles the text into the server build.
