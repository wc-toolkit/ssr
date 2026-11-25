# @wc-toolkit/wc-ssr-shim

The browser-API shim that the renderer runs inside. It is not a library you import. The build bundles it into the wasm module, and it provides the DOM globals that your components need during a server render: `HTMLElement`, `customElements`, `attachShadow`, `CSSStyleSheet`, `EventTarget`, `console`, and the other globals listed in the [contributing guide](CONTRIBUTING.md).

To render components, install [`@wc-toolkit/wc-ssr-host`](../wc-ssr-host/README.md) instead.

## What you get

Your components see two tiers of DOM, chosen per page from each component's `domComplexity`:

- **Minimal**: a small DOM for components that use only the basics (attributes, shadow roots, static styles). Fast to load.
- **Full**: linkedom with fixes for Lit, FAST, Stencil, and LWC. Used when a component needs a real DOM (queries, `closest`, ancestor reads, imperative DOM work).

Browser APIs that cannot run on the server are either stubbed or left to fail on purpose. Event listeners do not fire, timers never run, and `ResizeObserver` and `IntersectionObserver` are absent, so a component that needs them must be marked `client-only`.

## Using it

You don't need to build or configure this package. The published wasm module from `@wc-toolkit/wc-ssr-host` already contains it.

If you change how the shim behaves, see the [contributing guide](CONTRIBUTING.md) for the build and the tests.
