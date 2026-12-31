# Set up SSR in an existing app

Use this guide when adding `@wc-toolkit/ssr` to an application that already has a server framework and web components. Do not replace the app's server with the standalone server from the [Quick start](../README.md#quick-start).

## Setup workflow

1. **Inspect before editing.** Identify the app framework, component package, current package manager (`packageManager` in `package.json`, otherwise its lockfile), server/client build scripts, and how the app loads custom elements in the browser. Check the component package's README and `exports` map for an SSR entry such as `@acme/ui/ssr`. Preserve the existing package manager and scripts.
2. **Prefer the library's SSR preset when available.** A library preset should provide the components, manifest, and renderer setup behind a small API such as `renderPage`, `head`, and `middleware`. Follow that library's instructions and connect its middleware to your framework. Do not rebuild the library's components or recreate its manifest unless its docs require it. See [Component library presets](../packages/ssr/README.md#component-library-presets) for the library-author contract and example.
3. **Choose the closest runnable framework recipe.** Start from the framework table in [Framework guides](frameworks.md#server-frameworks), then read that example's README and source. Copy only the integration pattern that fits this app; do not copy the example app wholesale. The recipes show the lower-level setup for libraries without a preset.
4. **If there is no preset, build the server component bundle.** It must be one IIFE bundle that registers the elements. For Lit, build a server bundle with `isServer` enabled; use the plugin for the app's bundler or the documented alias. Keep the browser bundle appropriate for the client. See [Component bundles](../packages/ssr/README.md#component-bundles).
5. **If there is no preset, use the SSR manifest and create the renderer.** Prefer the component package's `ssr-manifest.json`. If the app owns the components, generate one with [`@wc-toolkit/cem-ssr-metadata`](manifest.md), or write the minimal required entries. Do not pass `custom-elements.json` as the SSR manifest. Call `createSsr` once during server startup and reuse it. Node loads wasm automatically through the package's Node export. Bundled servers may need wasm resolved and passed explicitly; edge runtimes need the bundler-provided wasm module. See [Wasm path](../packages/ssr/README.md#wasm-path) and [Edge runtimes](../packages/ssr/README.md#edge-runtimes).
6. **Rewrite only HTML responses.** Prefer the framework helper based on `renderResponse`. It buffers the complete HTML body, so do not use it on a streaming response. If component props depend on the current request, pass them as `{ state }` to `renderResponse(ssr, response, { state })`; state is keyed by tag and applies to every instance of that tag in that render. A library preset's middleware response also accepts per-response state.
7. **Place client code and hydration correctly.** The server-rendered custom element markup must precede the client component bundle. If using `hydrationScript` or a preset's `head()`, place that script before the client bundle. The default hydration mode is based on the manifest; verify it for mixed-framework pages. See [Hydration](hydration.md).

## Verify the result

Run checks using the app's existing package manager and scripts:

1. Build the client and server component bundles, then run `wc-ssr doctor --manifest <manifest> --components <server-bundle> --html <sample-page.html>`.
2. Make a request to a rendered route and confirm the response source contains `<template shadowrootmode="open">` inside the expected custom element.
3. Load that route in a browser with the client bundle enabled. Check for browser errors, duplicate content, lost server content, and that interactive behavior works.
4. If the framework streams HTML, verify that SSR is applied only on a path that deliberately buffers the response, or integrate at a non-streaming render hook.

## Compatibility boundaries

- Components on the client-only tier or missing from the manifest remain for the browser.
- Server renders do not run event listeners, timers, or network work. Fetch request data first and pass serializable values through `state`.
- The `replace` hydration script clears all declarative shadow roots on the page, not just roots for one framework. Mixed-framework pages need a browser check.
- `solidStartMiddleware(ssr)` uses the renderer's default state. For request-specific data there, use a custom middleware that calls `ssr.render(body, { state })`.
- Examples and framework-specific constraints are indexed in [Framework guides](frameworks.md). The full option reference is in [`@wc-toolkit/ssr`](../packages/ssr/README.md).
