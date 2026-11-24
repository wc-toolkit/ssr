# wc-ssr

Framework-agnostic Web Component SSR engine: Rust + QuickJS (`rquickjs`) compiled to
`wasm32-wasip1`, with a zero-dependency TypeScript host.

## Layout

- `crates/wc-ssr-wasm` — Rust library and wasm module.
  - `lib.rs`: `render_html(raw_html, manifest_json, component_bundle_js, state_json)`.
  - `rewrite.rs`: `lol_html` rewriting. Inserts `<template shadowrootmode="open">` after each rendered host's opening tag.
  - `manifest.rs`: parses the Custom Elements Manifest and its `x-ssr` metadata.
  - `engine.rs`: QuickJS runtime. Picks the minimal or full shim, runs the component bundle, and drains pending jobs so async renders (Lit) finish.
  - `abi.rs`: wasm exports (`wc_alloc`, `wc_free`, `wc_render`) that take and return JSON.
- `packages/ssr-shim` — DOM shims bundled as IIFEs and embedded into the module.
  - `src/index.ts` — minimal tier: `HTMLElement`, `customElements`, `attachShadow`, attribute reflection, `CSSStyleSheet`, no-op events.
  - `src/full.ts` — full tier: `linkedom` installed as globals, with workarounds for the gaps Lit needs (see below).
- `packages/wc-ssr-host` — `@wc-ssr/host`: zero-dependency loader (its own WASI stubs, so it runs on Node, Bun, Deno, and edge runtimes) plus middleware helpers.
- `examples/components.js` — Vanilla components used by the tests.
- `examples/lit/counter.js` — Lit component used by the Lit tests.
- `examples/fast/counter.js` — FAST component used by the FAST tests.
- `examples/stencil/` — Stencil component built with `stencil build` (`dist-custom-elements`), then bundled by `scripts/build-examples.mjs`.
- `examples/lwc/` — LWC component compiled by `@lwc/rollup-plugin` (synthetic shadow disabled).
- `packages/ssr-shim/src/custom-elements.ts` — define-time lifecycle capture and binding.
- `tests/` — end-to-end tests that run the shipped wasm through `@wc-ssr/host`.

## Usage

Requires `brew install wasi-libc` (QuickJS's C code needs a WASI sysroot).

```sh
pnpm install
pnpm test          # builds the shims, examples, wasm and host, then runs tests
```

```js
import { createSsr } from "@wc-ssr/host";
import { cem } from "./helpers.js"; // any CEM with x-ssr metadata

const ssr = await createSsr({
  wasm: await readFile("node_modules/@wc-ssr/host/dist/wc_ssr_wasm.wasm"),
  manifest: manifestJson,        // object or JSON string
  components: componentBundleJs, // IIFE that calls customElements.define
  state: { "my-card": { items: ["a"] } },
});
const html = ssr.render(pageHtml);
```

Middleware (`@wc-ssr/host/middleware`):

- `astroMiddleware(ssr)` — `export const onRequest = astroMiddleware(ssr)`.
- `sveltekitHandle(ssr)` — `export const handle = sveltekitHandle(ssr)` in `hooks.server.ts`.
- `createRequestHandler(ssr, handler)` — wraps any `(Request) => Response` handler, including Next.js route handlers.
- `renderResponse(ssr, response)` — the building block for the above.

Next.js: middleware cannot rewrite the body of a page Next renders itself. Use `createRequestHandler` in route handlers, or render the page in your own handler.

## Rendering rules

- `domComplexity: "client-only"` — left untouched.
- `domComplexity: "minimal"` (default) — rendered with the minimal shim.
- `domComplexity: "full"` — rendered with the full shim (linkedom). The tier is per document: if any declared component is `full`, every component in that render uses the full tier.
- `staticStyles` — emitted as `<style>` inside the shadow template, before the rendered content.
- `dependencies` — when non-empty, the component's shadow fragment is rendered again for nested custom elements. Components without dependencies are not recursed into.
- `needsAncestorStack` — when any component sets it, the rewriter tracks open ancestors and passes them to components as `ssrContext.ancestors`.
- `needsLightDomChildren` — error: not implemented yet (`lol_html` cannot capture raw inner HTML).
- `state` is keyed by tag name: `{ "my-card": { "items": ["a"] } }` sets `items` on every `<my-card>`.
- Nesting depth is limited to 15.

## Full tier: linkedom gaps and workarounds

`linkedom` is a good base, but Lit needed four fixes in `packages/ssr-shim/src/`:

1. `TreeWalker.currentNode` assignments are ignored, and Lit reuses one walker. `tree-walker.ts` provides a walker that honors them.
2. Lit marks child bindings with `<?lit$…$>`. The HTML spec turns that into a comment, but linkedom keeps it as text. `template-markup.ts` rewrites it to `<!--?lit$…$-->` when templates are parsed.
3. Lit's `attributeChangedCallback` is not called by linkedom's `setAttribute`. The full shim calls it.
4. linkedom's CSS code uses `Intl.NumberFormat` at load time, and the QuickJS build has no `Intl`. `polyfills.ts` provides a minimal stub.

FAST needed three more, all generic DOM gaps rather than FAST-specific code:

5. FAST batches updates with `requestAnimationFrame`. `full.ts` provides one that runs as a microtask.
6. `document.adoptNode` is missing. `template-markup.ts` provides an identity version.
7. The engine drains pending jobs after loading the component bundle, not only after each render. FAST registers elements in a microtask, so without this the element isn't defined when rendering starts.

One known difference: FAST ignores attribute changes made before an element is connected, so on the full tier `attributeChangedCallback` runs after `connectedCallback`. Browsers run it first. Attributes are still present before `connectedCallback`, so vanilla components that read them there work as expected.

Stencil needed these, also generic:

8. QuickJS has no `console`. Both shims provide one that collects messages in memory. Stencil reports component errors through it.
9. Stencil emits events on prop changes. linkedom has no `dispatchEvent` or `CustomEvent`, so the full shim adds them.
10. linkedom defines `observedAttributes` as a getter-only static on `HTMLElement`, and component libraries assign it on subclasses (LWC does). The full shim replaces it with a writable property.
11. The render is now two steps: `start` creates and connects the element, the engine drains all pending work (Stencil and FAST update in microtasks), then `finish` serializes the shadow root. Reading the shadow root right after the render's `await` captured it too early.

12. Lifecycle callbacks are captured when `customElements.define` runs and bound to each element as own properties (`custom-elements.ts`), as browsers do. linkedom looked them up on the element at call time, and LWC swaps the element's prototype during construction, so the callbacks were lost. This is the one fix that is about the custom element protocol rather than a single DOM API.
13. QuickJS has no `process`. The full shim provides `process.env.NODE_ENV = "production"`, which LWC's dev build reads at load.

Known difference, expanded: on the full tier `attributeChangedCallback` runs after `connectedCallback` for every attribute, not only observed ones. linkedom reports no `observedAttributes` for Stencil components, so filtering by it would drop their attributes.

Lit's `<!--?lit$…$-->` markers stay in the output. Lit needs them to hydrate on the client, so the tests match them by pattern instead of exact text.

## Findings

- `rquickjs` 0.14 builds for `wasm32-wasip1` on macOS with `wasi-libc` installed.
- The wasm module is about 2 MB. It has no `_start` or `_initialize`, so hosts instantiate it with WASI imports and call the exports.
- The full shim bundle (linkedom) is about 820 KB. The component bundle and manifest are sent to the wasm module on every render call. Caching the engine per bundle is the next performance step.
- Lit on the minimal tier fails at import: `document is not defined`.
- A caution for testing: Lit's `node` export condition loads an SSR build with a different DOM path. Test Lit through the browser build (what esbuild produces here), not by importing it directly in Node.
- Components that render themselves in the full tier recurse until the stack overflows, as they would in a browser. The depth limit only applies to `dependencies` recursion.
- pnpm 11 blocks esbuild's install script unless allowed (`allowBuilds` in `pnpm-workspace.yaml`). The shims are built with esbuild's JS API because the CLI shim failed under pnpm.

## Framework status

| Framework | Status | Notes |
| --- | --- | --- |
| Vanilla | Works (minimal and full tier) | |
| Lit | Works (full tier) | Needs the four linkedom fixes above. |
| FAST | Works (full tier) | Needs the FAST fixes above. |
| Stencil | Works (full tier) | Compiled with Stencil's `dist-custom-elements` target. Needs the Stencil fixes above. |
| LWC | Works (full tier) | Compiled with `@lwc/rollup-plugin` (synthetic shadow disabled). Needs the custom element lifecycle fix below. |

## Not yet covered

- `needsLightDomChildren` (needs a DOM parser for those hosts).
- `staticStyles` deduplication across instances. Shadow roots cannot share document styles, so each instance gets its own `<style>`.
- Streaming output. The middleware reads the whole response body.
- Engine caching and bundle size reduction (linkedom is most of the full-tier cost).
