# @wc-toolkit/wc-ssr-host

Server-side rendering for Web Components. It renders each declared custom element to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the page shows the component's markup before any JavaScript runs.

The renderer is framework-agnostic. It runs your component bundle in a sandboxed JavaScript engine compiled to WebAssembly, and it reads a [Custom Elements Manifest](https://github.com/webcomponents/custom-elements-manifest) to decide how each component is rendered. It works with Lit, FAST, Stencil, LWC, and plain custom elements. The package has no runtime dependencies and runs on Node, Bun, Deno, and edge runtimes such as Cloudflare Workers.

## Install

```sh
npm install @wc-toolkit/wc-ssr-host
```

You also need:

- A Custom Elements Manifest (`custom-elements.json`) whose declarations carry `x-ssr` metadata. Generate it with [`@wc-toolkit/cem-plugin-ssr-metadata`](../cem-plugin-ssr-metadata/README.md), or write it by hand.
- Your components, bundled as one IIFE script that calls `customElements.define`. Any bundler works (esbuild, Rollup, Vite).

## Render a page

```js
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/wc-ssr-host";

const require = createRequire(import.meta.url);
const ssr = await createSsr({
  wasm: await readFile(require.resolve("@wc-toolkit/wc-ssr-host/wasm")),
  manifest: manifestJson,        // object or JSON string
  components: componentBundleJs, // IIFE that calls customElements.define
  state: { "my-card": { items: ["a"] } }, // optional props, keyed by tag name
});

const html = ssr.render(pageHtml);
```

`createSsr` returns a `ProfiledSsr`. Use `render` in production. `renderProfiled` returns the same HTML plus timings for diagnosis, and adds overhead.

`render(html, { state })` overrides the default state for one render.

### Options

| Option | Type | Notes |
| --- | --- | --- |
| `wasm` | `WebAssembly.Module`, `BufferSource`, or a promise for either | Pass a `WebAssembly.Module` on edge runtimes that cannot compile from bytes. |
| `manifest` | `object` or `string` | The Custom Elements Manifest with `x-ssr` metadata. |
| `components` | `string` | The bundled component JavaScript. |
| `state` | `Record<string, unknown>` | Props keyed by tag name. Applied to every instance of that element. |

Errors from the renderer are thrown as `SsrError`.

## Wasm path

Resolve the module through the package (`@wc-toolkit/wc-ssr-host/wasm`), not a relative path. After a framework bundles your server code, a relative path points into `dist/` and fails.

Import component sources as text (`?raw` in Vite, or your bundler's text loader). Reading them from disk at runtime has the same relative-path problem.

## Component bundles

Bundle the components you render for the server, not for the browser alone. Lit reads a flag, `isServer`, which is `false` in browser builds. Components from libraries such as Web Awesome guard browser-only code with `if (isServer) return;`. In a browser build that guard does not protect them, so their browser-only calls (such as `ResizeObserver`) fail during the render. Build the server bundle with the Lit `isServer` export aliased to `true`:

```js
// esbuild plugin for the server bundle
const isServerFlag = {
  name: "server-flag",
  setup(build) {
    build.onResolve({ filter: /lit-html\/is-server\.js$/ }, () => ({ path: "server-flag", namespace: "server-flag" }));
    build.onLoad({ filter: /.*/, namespace: "server-flag" }, () => ({ contents: "export const isServer = true;", loader: "js" }));
  },
};
```

This changes only the flag, not Lit's rendering. The static analyzer recognizes these guards, so the components keep their `full` or `minimal` tier.

## Framework middleware

Import from `@wc-toolkit/wc-ssr-host/middleware`:

- `astroMiddleware(ssr)`: `export const onRequest = astroMiddleware(ssr)`.
- `sveltekitHandle(ssr)`: `export const handle = sveltekitHandle(ssr)` in `hooks.server.ts`.
- `createRequestHandler(ssr, handler)`: wraps any `(Request) => Response` handler, including Next.js route handlers.
- `renderResponse(ssr, response)`: the building block for the above.

Next.js middleware cannot rewrite the body of a page that Next renders itself. Use `createRequestHandler` in route handlers, or render the page in your own handler.

```js
// src/middleware.js (Astro)
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/wc-ssr-host";
import { astroMiddleware } from "@wc-toolkit/wc-ssr-host/middleware";
import components from "./components/counter.js?raw";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/wc-ssr-host/wasm"));
const ssr = await createSsr({ wasm, components, manifest });
export const onRequest = astroMiddleware(ssr);
```

## Edge runtimes (Cloudflare Workers)

Workers do not compile WebAssembly from bytes. Pass the module the bundler provides:

```js
import { createSsr } from "@wc-toolkit/wc-ssr-host";
import wasmModule from "./wc_ssr_wasm.wasm"; // wrangler: [[rules]] type = "CompiledWasm"
import components from "./components.txt";   // wrangler: [[rules]] type = "Text"

const ssrPromise = createSsr({ wasm: wasmModule, manifest, components }); // await once, then reuse
```

`createSsr` accepts a `WebAssembly.Module`, bytes, or a promise for either. See [`examples/worker`](../../examples/worker/README.md).

## Hydration

The server markup is correct, but what the client bundle does with it is a page decision:

- **Keep** (default, no extra code). The server markup stays. FAST and LWC components keep it. Components that re-render on connect replace it, and Lit and Stencil append a second copy.
- **Replace**. Include `clearServerShadowRootsScript`, exported from this package, before the client bundles. It empties each declarative shadow root so each component renders once. The server content shows until the bundles run, so the props in `state` must match what the client renders.

Recommendation: keep for FAST and LWC, replace for Lit and Stencil, and either for vanilla components, depending on whether they re-render on connect. Lit and Stencil also have their own hydration builds, which this engine does not emit markers for.

## Framework status

| Framework | Status | Notes |
| --- | --- | --- |
| Vanilla | Works, minimal and full tier | |
| Lit | Works, full tier | Client bundle duplicates the server render unless you use replace mode. |
| FAST | Works, full tier | Hydrates in keep mode once the component sets `start` in its constructor. |
| Stencil | Works, full tier | Build with Stencil's `dist-custom-elements` target. |
| LWC | Works, full tier | Build with `@lwc/rollup-plugin` with synthetic shadow disabled. |

## Rendering tiers and metadata

Each component's `x-ssr` metadata chooses its rendering tier:

- `client-only`: left untouched.
- `minimal` (default): rendered with the minimal shim.
- `full`: rendered with the full DOM (linkedom). A document with any full-tier component runs every component on the full tier.

Other fields:

- `dependencies`: nested custom elements that are rendered inside this component's shadow root.
- `needsLightDomChildren`: the light DOM children are passed to the component as `this.innerHTML`.
- `needsAncestorStack`: the component sees a real DOM ancestor chain (`closest`, `parentElement`).
- `staticStyles`: CSS emitted inside the shadow template (minimal tier only).

Nesting depth is limited to 15.

## Limits

- Event listeners and timers do not run on the server. `dispatchEvent` is a no-op.
- `@consume` context is not supported.
- Some framework behavior differs from browsers. The repository [README](../../README.md) lists the full-tier differences.
- `Intl` is limited to `NumberFormat`. Date and time formatting is not available yet.

See the repository [README](../../README.md) for the full engine description and the [benchmarks](../../BENCHMARKS.md).
