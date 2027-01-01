# @wc-toolkit/ssr-shim

The browser-API shim that the renderer runs inside. It is not a library you import. The build bundles it into the wasm module, and it provides the DOM globals that your components need during a server render: `HTMLElement`, `customElements`, `attachShadow`, `CSSStyleSheet`, `EventTarget`, `console`, and the other globals listed in the [contributing guide](CONTRIBUTING.md).

To render components, install [`@wc-toolkit/ssr`](../ssr/README.md) instead.

## What you get

Your components see two tiers of DOM, chosen per page from each component's `domComplexity`:

- **Minimal**: a small DOM for components that use only the basics (attributes, shadow roots, static styles). Fast to load.
- **Full**: linkedom with fixes for Lit, FAST, Stencil, and LWC. Used when a component needs a real DOM (queries, `closest`, ancestor reads, imperative DOM work). `<style>.sheet.cssRules` exposes parsed top-level style rules and declaration lookup; at-rules are omitted, and styles are not computed or applied.

Browser APIs that cannot run on the server are either stubbed or left to fail on purpose. Event listeners do not fire, timers never run, `requestAnimationFrame` runs callbacks as microtasks, `localStorage` and `sessionStorage` are empty in-memory stores that reset for every render, and `ResizeObserver` and `IntersectionObserver` are no-op stubs whose callbacks never fire. Components that depend on observer callbacks or persisted storage for their initial markup should guard them, set `domComplexity: "client-only"`, or add the `@ssr client-only` JSDoc tag. APIs such as `getContext` are absent, so unguarded use is classified `client-only`.

## Using it

You don't need to build or configure this package. The published wasm module from `@wc-toolkit/ssr` already contains it.

If you change how the shim behaves, see the [contributing guide](CONTRIBUTING.md) for the build and the tests.
