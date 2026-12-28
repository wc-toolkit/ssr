# @wc-toolkit/ssr-example-ui

Shared example component package for the runnable apps in `examples/`. It defines `acme-counter` and `acme-card`, their hand-written SSR manifest, and preset entries used in place of a published component library.

- `index.js`: the component definitions.
- `ssr-manifest.json`: hand-written SSR manifest (`minimal` tier for both elements).
- `ssr.js`: Node preset (`getSsr`, `renderPage`, `head`, `middleware`).
- `ssr-edge.js`: `createEdgePreset({ components, wasm })` for edge runtimes.
- `build.mjs`: bundles `index.js` to `dist/ssr-components.js`, a module exporting the bundle as a string.
- `custom-elements.json`: component metadata for the examples.

## Build

From the repository root:

```sh
pnpm build:ui-components
```
