# @wc-toolkit/ssr-elements-example

Component fixtures for framework custom elements: Preact, Svelte, Solid, Vue, and Angular Elements. Each fixture builds to an IIFE bundle in `dist/` that `tests/elements.test.mjs` renders through `@wc-toolkit/ssr`.

These are integration fixtures, not runnable apps. They show the tooling each framework uses:

- **Preact**: `preact-custom-element`
- **Svelte**: `<svelte:options customElement="svelte-counter" />`, compiled with `customElement: true`
- **Solid**: `solid-element`
- **Vue**: `defineCustomElement`
- **Angular Elements**: `createCustomElement` (connects, but does not render on the server yet; tracked as a skipped test)

Each manifest entry sets `domComplexity: "full"`, which these runtimes need.

## Build

From the repository root:

```sh
pnpm build:elements   # writes examples/elements/dist/*.js
```
