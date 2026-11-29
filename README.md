# wc-ssr

Framework-agnostic Web Component SSR engine: Rust + QuickJS (`rquickjs`) compiled to
`wasm32-wasip1`, with a zero-dependency TypeScript host.

Packages: [`@wc-toolkit/wc-ssr-host`](packages/wc-ssr-host/README.md) (use this to render),
[`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md) (generates `x-ssr` metadata),
and the [examples](examples/). To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md).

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
- `packages/wc-ssr-host` — `@wc-toolkit/wc-ssr-host`: zero-dependency loader (its own WASI stubs, so it runs on Node, Bun, Deno, and edge runtimes) plus middleware helpers.
- `examples/components.js` — Vanilla components used by the tests.
- `examples/lit/counter.js` — Lit component used by the Lit tests.
- `examples/fast/counter.js` — FAST component used by the FAST tests.
- `examples/stencil/` — Stencil component built with `stencil build` (`dist-custom-elements`), then bundled by `scripts/build-examples.mjs`.
- `examples/lwc/` — LWC component compiled by `@lwc/rollup-plugin` (synthetic shadow disabled).
- `packages/ssr-shim/src/custom-elements.ts` — define-time lifecycle capture and binding.
- `tests/` — end-to-end tests that run the shipped wasm through `@wc-toolkit/wc-ssr-host`, plus Chrome checks in `browser.test.mjs`.

## Usage

Requires `brew install wasi-libc` (QuickJS's C code needs a WASI sysroot).

```sh
pnpm install
pnpm test          # builds the shims, examples, wasm and host, then runs tests
```

```js
import { createSsr } from "@wc-toolkit/wc-ssr-host";
import { cem } from "./helpers.js"; // any CEM with x-ssr metadata

const ssr = await createSsr({
  wasm: await readFile("node_modules/@wc-toolkit/wc-ssr-host/dist/wc_ssr_wasm.wasm"),
  manifest: manifestJson,        // object or JSON string
  components: componentBundleJs, // IIFE that calls customElements.define
  state: { "my-card": { items: ["a"] } },
});
const html = ssr.render(pageHtml);
```

Astro (`examples/astro-app`, tested end to end):

```js
// src/middleware.js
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

Two details matter once the framework bundles the middleware:

- Resolve the wasm through the package (`@wc-toolkit/wc-ssr-host/wasm`), not a relative path. A relative path points into `dist/` after bundling and fails.
- Import component sources with `?raw` (Vite) or your bundler's text loader. Reading them from disk at runtime has the same relative-path problem.

Middleware (`@wc-toolkit/wc-ssr-host/middleware`):

- `astroMiddleware(ssr)` — `export const onRequest = astroMiddleware(ssr)`.
- `sveltekitHandle(ssr)` — `export const handle = sveltekitHandle(ssr)` in `hooks.server.ts`.
- `createRequestHandler(ssr, handler)` — wraps any `(Request) => Response` handler, including Next.js route handlers.
- `renderResponse(ssr, response)` — the building block for the above.

Next.js: middleware cannot rewrite the body of a page Next renders itself. Use `createRequestHandler` in route handlers, or render the page in your own handler.

## Rendering rules

- `domComplexity: "client-only"` — left untouched.
- `domComplexity: "minimal"` (default) — rendered with the minimal shim.
- `domComplexity: "full"` — rendered with the full shim (linkedom). The tier is per document: if any declared component is `full`, every component in that render uses the full tier.
- `staticStyles` — emitted as `<style>` inside the shadow template, before the rendered content, on the minimal tier only. Full-tier runtimes emit their own styles, so injecting them too duplicated the CSS (confirmed for Lit).
- `dependencies` — when non-empty, the component's shadow fragment is rendered again for nested custom elements. Components without dependencies are not recursed into.
- `needsAncestorStack` — the component gets a real DOM ancestor chain on the full tier. Each ancestor is recreated (tag and attributes) around the component, so `closest`, `parentElement`, and selectors like `closest("[data-theme]")` see the real ancestors. The chain stops at the component's shadow root, as in browsers. Components that need it force the full tier for the document.
  - `this.ssrContext.elements` (tag and attributes) and `this.ssrContext.ancestors` (tag names) give the full chain across shadow roots, for cross-boundary context.
  - Known difference: a top-level component inside a shadow root reports `parentElement` as `body` (browsers report `null`), and `parentNode` also reaches `body`. Overriding `parentElement` on the instance broke FAST's pre-upgrade property handling, so this is left as is.
  - `@consume` context is not supported. The context protocol needs event propagation, which the shims do not implement.
- `needsLightDomChildren` — the light DOM children of each host are captured before rendering and passed to the component as `this.innerHTML`. `lol_html` cannot return raw inner HTML, so `light_dom.rs` rebuilds it from the token stream. The output is the same as the DOM serialization for well-formed markup. The page output still contains the light DOM as written.
- `state` is keyed by tag name: `{ "my-card": { "items": ["a"] } }` sets `items` on every `<my-card>`.
- Nesting depth is limited to 15.
- Tiers are chosen per document. A document with any full-tier component (or any component with `needsAncestorStack`) runs every component on the full tier. A self-rendering component on the full tier overflows the JS stack before the depth limit applies.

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
- Performance: the shims are minified (about 450 KB for the full shim). Compiled bytecode for the shim and component bundle is cached per tier and bundle hash, up to 16 bundles. Each render still runs in a fresh QuickJS runtime, so no module state carries over between renders. A full-tier render with an LWC component takes about 18 ms (BENCHMARKS.md), down from about 57 ms before caching. Minimal-tier renders take about 0.25 ms for one element, and each extra element adds about 0.01 ms. Full-tier renders still pay about 13 ms of shim loading per render. See docs/performance-results.md.
- Runtimes: the host has been smoke-tested on Node 24, Bun 1.3, and Deno 2.9 (`pnpm smoke:runtimes`), and the Cloudflare Workers runtime (`workerd`, via `wrangler dev`) is tested end to end in `examples/worker`.
- Lit on the minimal tier fails at import: `document is not defined`.
- A caution for testing: Lit's `node` export condition loads an SSR build with a different DOM path. Test Lit through the browser build (what esbuild produces here), not by importing it directly in Node.
- Components that render themselves in the full tier recurse until the stack overflows, as they would in a browser. The depth limit only applies to `dependencies` recursion.
- pnpm 11 blocks esbuild's install script unless allowed (`allowBuilds` in `pnpm-workspace.yaml`). The example bundles and benchmarks still build with esbuild's JS API. The shims are built with `vp pack` (Vite+) from `packages/ssr-shim/vite.config.ts`.

## Browser verification

`tests/browser.test.mjs` runs these checks in Chrome with `puppeteer-core`. It uses the Chrome at `/Applications/Google Chrome.app` unless `CHROME_PATH` is set, and skips if Chrome is missing.

`scripts/browser-fixture.mjs` writes two pages to `tmp/`: `dsd-ssr-only.html` (engine output only) and `dsd-hydrate.html` (the same output with the client bundles inlined, plus a `process` shim for the LWC bundle). Load them in Chrome and inspect each host's `shadowRoot`.

Results with Chrome:

- Declarative Shadow DOM from the engine parses in Chrome for all five frameworks, and each shadow root matches the engine's output. The test asserts the exact shadow contents.
- With client bundles loaded:
  - LWC: the server content is kept, not duplicated.
  - Vanilla: content is kept when `connectedCallback` doesn't re-render. Components that do re-render (`my-card`, `my-badge` in the fixture) replace the server markup, and they lose their state because the client gets no props.
  - Lit and Stencil: duplicated. Each client bundle appends a new render after the server markup. Both need their own hydration entry point (`@lit-labs/ssr-client` hydrate, Stencil's hydrate build), and their SSR markers differ from ours.
  - FAST: correct once the example sets `start` in the constructor. A class field (`start = 0`) shadows FAST's accessor and was a bug in the example, not the engine.

### Hydration decision

The engine guarantees the server markup. What the client bundle does with it is a page-level choice, and the engine can't make it per framework without special cases. Two modes:

- **Keep** (default, no extra code). The server markup stays. Components that don't re-render on connect (FAST, LWC) keep it. Components that re-render replace it with their own output, and state they never received is lost (vanilla `my-card` in the fixture). Lit and Stencil append a second copy.
- **Replace** (`clearServerShadowRootsScript`, exported from `@wc-toolkit/wc-ssr-host`). Include the script before the client bundles. It empties each declarative shadow root, so each component renders once. Cost: the server content is visible until the bundles run, then swapped. Props from state still have to match the server render, or the re-render will differ.

The alternative for Lit and Stencil is their own hydration builds (`@lit-labs/ssr-client`, Stencil's hydrate target). Those need framework-specific SSR markers that this engine does not emit, so they aren't used here. FAST's hydration markers are also not emitted, so FAST uses keep mode.

Recommendation: keep mode for FAST and LWC; replace mode for Lit and Stencil; either for Vanilla, depending on whether its components re-render on connect.

## Framework status

| Framework | Status | Notes |
| --- | --- | --- |
| Vanilla | Works (minimal and full tier) | |
| Lit | Works (full tier) | Needs the four linkedom fixes above. Client bundle duplicates the server render without Lit's hydrate entry point. |
| FAST | Works (full tier) | Needs the FAST fixes above. Client hydration verified in Chrome. |
| Stencil | Works (full tier) | Compiled with Stencil's `dist-custom-elements` target. Client bundle duplicates the server render without Stencil's hydrate build. |
| LWC | Works (full tier) | Compiled with `@lwc/rollup-plugin` (synthetic shadow disabled). Needs the custom element lifecycle fix below. |

## Generating x-ssr metadata

`packages/cem-ssr-metadata` is a Custom Elements Manifest analyzer plugin that derives `x-ssr` from each component's source. `custom-elements-manifest.config.mjs` at the root shows the setup, and `examples/manifest/custom-elements.json` is its output for the examples. Its README has the rules and limits.

Known gap: FAST components register with `FastCounter.define({ name })`, which the analyzer doesn't recognize, so the plugin can't attach metadata to them yet. Their manifest entries need hand-written `x-ssr` until that's handled.

## Edge runtimes (Cloudflare Workers)

Workers do not compile WebAssembly from bytes, so pass the module that the bundler provides:

```js
import { createSsr } from "@wc-toolkit/wc-ssr-host";
import wasmModule from "./wc_ssr_wasm.wasm"; // wrangler: [[rules]] type = "CompiledWasm"
import components from "./components.txt";   // wrangler: [[rules]] type = "Text"

const ssrPromise = createSsr({ wasm: wasmModule, manifest, components }); // await it once, then reuse
```

`createSsr` accepts a `WebAssembly.Module`, or the bytes, or a promise for either. `examples/worker` shows the full setup and is tested with `wrangler dev --local`.

## Performance

See [BENCHMARKS.md](BENCHMARKS.md) and [docs/performance-results.md](docs/performance-results.md). `node scripts/bench.mjs` regenerates the benchmark table with fresh processes per sample (it also runs `scripts/bench-worker.mjs` for the workerd numbers), and `pnpm build` must have run first.

[CEM-guided capability selection](docs/cem-capabilities.md) is an experiment:
for a known Vanilla-only route in a mixed manifest, selecting the minimal tier
cut warm render latency from ~13–14 ms to ~0.24 ms. The default renderer is
unchanged; full-tier pages still pay the full shim cost.

The [real-library pilot](docs/real-library-pilot.md) renders four Charm UX and Web Awesome
card cases (defaults, attributes, slotted header/footer). Shadow structure and CSS rules match
the browser for all four, using metadata from the cem-generator pipeline. This covers only those
cards, not full library compatibility.

For diagnosis, `createSsr` returns a `ProfiledSsr`, which adds `renderProfiled(html)`. It returns the same HTML plus per-stage timings (`profile.stages`) and host timings (`profile.host`). `node scripts/profile.mjs <scenario-id>` prints a stage table across fresh processes. Plain `render` does not collect timings, and the `Ssr` interface is unchanged: `ProfiledSsr` extends it.

## Comparison with Lit SSR and FAST SSR

See [packages/ssr-comparison/COMPARISON.md](packages/ssr-comparison/COMPARISON.md). It measures each renderer on the same Lit and FAST components. Native Lit and FAST renders are 40–1400× faster per render, but they can't render Vanilla, Stencil, or LWC components, and FAST SSR cannot run imperative DOM code.

## Module strictness

Component and shim bundles are evaluated as ES modules, so they run in strict mode. This is required for bytecode caching. A bundle that depends on sloppy-mode behavior (for example, assigning to an undeclared variable) will fail. Bundles from modern toolchains are strict already.

## Not yet covered

- `staticStyles` deduplication across instances. Shadow roots cannot share document styles, so each instance gets its own `<style>`.
- Streaming output. The middleware reads the whole response body, and the renderer works on the whole document.
- SvelteKit. The `sveltekitHandle` helper is only tested with stubs.
- Vercel Edge, Deno Deploy, and other edge hosts. Only `workerd` has been run.
- FAST's before-connect attribute handling (see the attribute ordering note).
