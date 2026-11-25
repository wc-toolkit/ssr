# @wc-toolkit/wc-ssr-stencil-example

A Stencil counter component, built as a Custom Elements bundle, that the renderer server-renders. Use it as a reference for Stencil components with wc-ssr.

## What it shows

- `src/components/stencil-counter` is the component, using Stencil's `dist-custom-elements` output.
- `stencil.config.ts` sets the output target. The build writes to `dist/`.
- The root `scripts/build-examples.mjs` runs `stencil build` for this example, then bundles `entry.js` into `dist-bundle/counter.js`, which the renderer loads.

## Build it

From the repository root:

```sh
pnpm build:examples     # runs stencil build here, then bundles dist-bundle/counter.js
```

Then `pnpm test` renders the component through `tests/stencil.test.mjs`.

## Notes

- Stencil's hydration build is not used. The engine does not emit Stencil's hydration markers, so client-side Stencil appends a second copy of the server markup unless you use replace mode. See the [host README](../../packages/wc-ssr-host/README.md#hydration).
- `dist/`, `dist-bundle/`, and `src/components.d.ts` are generated.
