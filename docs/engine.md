# How the engine works

Details for contributors and anyone debugging render output. For usage, see the [README](../README.md).

## Rendering rules

- `domComplexity: "client-only"`: left untouched.
- `domComplexity: "minimal"` (default): rendered with the minimal shim.
- `domComplexity: "full"`: rendered with the full shim (linkedom). The tier is per document: if any declared component is `full`, every component in that render uses the full tier.
- `staticStyles`: emitted as `<style>` inside the shadow template, before the rendered content, on the minimal tier only. Full-tier runtimes emit their own styles, so injecting them too duplicated the CSS (confirmed for Lit).
- `dependencies`: when non-empty, the component's shadow fragment is rendered again for nested custom elements. Components without dependencies are not recursed into.
- `needsAncestorStack`: the component gets a real DOM ancestor chain on the full tier. Each ancestor is recreated (tag and attributes) around the component, so `closest`, `parentElement`, and selectors like `closest("[data-theme]")` see the real ancestors. The chain stops at the component's shadow root, as in browsers. Components that need it force the full tier for the document.
  - `this.ssrContext.elements` (tag and attributes) and `this.ssrContext.ancestors` (tag names) give the full chain across shadow roots, for cross-boundary context.
  - Known difference: a top-level component inside a shadow root reports `parentElement` as `body` (browsers report `null`), and `parentNode` also reaches `body`. Overriding `parentElement` on the instance broke FAST's pre-upgrade property handling, so this is left as is.
  - `@consume` context is not supported. The context protocol needs event propagation, which the shims do not implement.
- `needsLightDomChildren`: the light DOM children of each host are captured before rendering and passed to the component as `this.innerHTML`. `lol_html` cannot return raw inner HTML, so `light_dom.rs` rebuilds it from the token stream. The output is the same as the DOM serialization for well-formed markup. The page output still contains the light DOM as written.
- `state` is keyed by tag name: `{ "my-card": { "items": ["a"] } }` sets `items` on every `<my-card>`.
- Nesting depth is limited to 15.
- Each render has a time limit (5 s by default) and a memory limit (64 MiB). QuickJS's interrupt handler and memory limit enforce them. A render that hits one fails with an `SsrError`. The benchmark pages use about 4 to 8 MiB. See the README's resource limits.
- Tiers are chosen per document. A document with any full-tier component (or any component with `needsAncestorStack`) runs every component on the full tier. A self-rendering component on the full tier overflows the JS stack before the depth limit applies.

## Server lifecycle and async work

What a component can rely on during a render. Each row is pinned by `tests/lifecycle.test.mjs`.

| Feature | Minimal tier | Full tier |
| --- | --- | --- |
| Constructor, `connectedCallback` | Runs | Runs |
| `attributeChangedCallback` (observed attributes) | Before `connectedCallback` | Before `connectedCallback` (FAST components: after, see above) |
| `disconnectedCallback` | Never runs | Never runs |
| Microtasks (`Promise.then`, `queueMicrotask`) | Run before the render returns | Run before the render returns |
| `setTimeout` | Defined, but the callback never runs | Defined, but the callback never runs |
| `fetch` | Not defined | Not defined |
| `requestAnimationFrame`, `MutationObserver` | Not defined | Defined (microtask-based rAF) |
| `addEventListener` | Accepted, listeners never fire | Accepted, listeners never fire |

So a component can do synchronous work and microtask work during a render. It can't wait on the network or on a timer. Fetch data before the render and pass it in `state`.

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

One known difference: FAST ignores attribute changes made before an element is connected, so for FAST components on the full tier `attributeChangedCallback` runs after `connectedCallback`. Browsers run it first. For vanilla components, both tiers run it before `connectedCallback` for observed attributes, as browsers do (`tests/lifecycle.test.mjs`).

Stencil needed these, also generic:

8. QuickJS has no `console`. Both shims provide one that collects messages in memory. Stencil reports component errors through it.
9. Stencil emits events on prop changes. linkedom has no `dispatchEvent` or `CustomEvent`, so the full shim adds them.
10. linkedom defines `observedAttributes` as a getter-only static on `HTMLElement`, and component libraries assign it on subclasses (LWC does). The full shim replaces it with a writable property.
11. The render is now two steps: `start` creates and connects the element, the engine drains all pending work (Stencil and FAST update in microtasks), then `finish` serializes the shadow root. Reading the shadow root right after the render's `await` captured it too early.
12. Lifecycle callbacks are captured when `customElements.define` runs and bound to each element as own properties (`custom-elements.ts`), as browsers do. linkedom looked them up on the element at call time, and LWC swaps the element's prototype during construction, so the callbacks were lost. This is the one fix that is about the custom element protocol rather than a single DOM API.
13. QuickJS has no `process`. The full shim provides `process.env.NODE_ENV = "production"`, which LWC's dev build reads at load.
14. linkedom parses `<style>.sheet` with `cssomnom`, which is most of the full shim's size. The full shim replaces it with `css-parse.ts`, which returns an empty sheet. Components that read `sheet.cssRules` on the server get zero rules. The full-tier shim went from 113 KB to 63 KB gzipped, and the wasm from 897 KB to 777 KB.

Known difference, expanded: for FAST components on the full tier, `attributeChangedCallback` runs after `connectedCallback` for every attribute, not only observed ones. linkedom reports no `observedAttributes` for Stencil components, so filtering by it would drop their attributes.

Lit's `<!--?lit$…$-->` markers stay in the output. Lit needs them to hydrate on the client, so the tests match them by pattern instead of exact text.

## Hydration decision

The engine guarantees the server markup. What the client bundle does with it is a page-level choice, and the engine can't make it per framework without special cases.

- **Keep** (default). Components that don't re-render on connect (FAST, LWC) keep the markup. Components that re-render replace it with their own output, and state they never received is lost (vanilla `my-card` in the fixture). Lit and Stencil append a second copy.
- **Replace** (`clearServerShadowRootsScript`). It empties each declarative shadow root, so each component renders once. Cost: the server content is visible until the bundles run, then swapped. Props from state still have to match the server render, or the re-render will differ.

The alternative for Lit and Stencil is their own hydration builds (`@lit-labs/ssr-client`, Stencil's hydrate target). Those need framework-specific SSR markers that this engine does not emit. FAST's hydration markers are also not emitted, so FAST uses keep mode.

## Browser verification

`tests/browser.test.mjs` runs these checks in Chrome with `puppeteer-core`. It uses the Chrome at `/Applications/Google Chrome.app` unless `CHROME_PATH` is set, and skips if Chrome is missing.

`scripts/browser-fixture.mjs` writes two pages to `tmp/`: `dsd-ssr-only.html` (engine output only) and `dsd-hydrate.html` (the same output with the client bundles inlined, plus a `process` shim for the LWC bundle). Load them in Chrome and inspect each host's `shadowRoot`.

- Declarative Shadow DOM from the engine parses in Chrome for all five frameworks, and each shadow root matches the engine's output.
- With client bundles loaded:
  - LWC: the server content is kept, not duplicated.
  - Vanilla: content is kept when `connectedCallback` doesn't re-render.
  - Lit and Stencil: duplicated without their own hydration entry points.
  - FAST: correct once the component sets `start` in its constructor. A class field (`start = 0`) shadows FAST's accessor.

## Performance notes

- `rquickjs` 0.14 builds for `wasm32-wasip1` on macOS with `wasi-libc` installed.
- The wasm module is about 2 MB. It has no `_start` or `_initialize`, so hosts instantiate it with WASI imports and call the exports.
- The shims are minified (about 450 KB for the full shim). The shim's bytecode is compiled at build time and embedded in the wasm, so no render compiles it. The component bundle is compiled on first use and cached per bundle hash, up to 16 bundles. `compileComponents` can compile it ahead of time into an artifact, and `createSsr({ artifact })` loads that instead, so the first render doesn't compile it. Each render still runs in a fresh QuickJS runtime, so no module state carries over between renders. Debug information is stripped from the embedded shim bytecode (about 408 KB, against 1.27 MB with it). The wasm is about 2.9 MB raw and 1.07 MB gzipped.
- Minimal-tier renders take about 0.25 ms for one element, and each extra element adds about 0.01 ms. Full-tier renders pay about 13 ms of shim loading per render. See [BENCHMARKS.md](../BENCHMARKS.md) and [docs/performance-results.md](performance-results.md).
- [CEM-guided capability selection](cem-capabilities.md) is an experiment. The [real-library pilot](real-library-pilot.md) covers four Charm UX and Web Awesome card cases only.
- `createSsr` returns a `ProfiledSsr`, which adds `renderProfiled(html)` with per-stage timings. `node scripts/profile.mjs <scenario-id>` prints a stage table across fresh processes.
- Comparison with Lit SSR and FAST SSR: [packages/ssr-comparison/COMPARISON.md](../packages/ssr-comparison/COMPARISON.md). Native Lit and FAST renders are much faster, but they can't render Vanilla, Stencil, or LWC components.

## Runtime and language notes

- The host has been smoke-tested on Node 24, Bun 1.3, and Deno 2.9 (`pnpm smoke:runtimes`), and on `workerd` via `wrangler dev` in `examples/worker`.
- Lit on the minimal tier fails at import: `document is not defined`.
- Lit's `node` export condition loads an SSR build with a different DOM path. Test Lit through the browser build (what esbuild produces here), not by importing it directly in Node.
- Components that render themselves in the full tier recurse until the stack overflows, as they would in a browser. The depth limit only applies to `dependencies` recursion.
- pnpm blocks esbuild's install script unless allowed (`allowBuilds` in `pnpm-workspace.yaml`).
- Component and shim bundles are evaluated as ES modules, so they run in strict mode. This is required for bytecode caching. A bundle that depends on sloppy-mode behavior (for example, assigning to an undeclared variable) will fail.

## Not yet covered

- `staticStyles` deduplication across instances. Shadow roots cannot share document styles, so each instance gets its own `<style>`.
- Streaming output. The middleware reads the whole response body, and the renderer works on the whole document.
- SvelteKit. The `sveltekitHandle` helper is only tested with stubs.
- Vercel Edge, Deno Deploy, and other edge hosts. `workerd` has been run. Vercel Edge is checked only with a local bundle and handler run (`tests/vercel-edge.test.mjs`), not with `vercel build` or a deployed function.
- FAST's before-connect attribute handling (see the attribute ordering note above).
- FAST registration with `FastCounter.define({ name })` is read by `cem-ssr-metadata` when the define call is in the class's file. A registration in another file needs a hand-written `x-ssr` entry.
