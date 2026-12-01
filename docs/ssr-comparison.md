# SSR implementations compared

How wc-ssr, Lit SSR, FAST (fast-ssr and fast-build), WebUI, and Stencil's hydrate app server-render Web Components. It covers what each one is, the APIs you call, the setup each needs, what each one can't do, and what we can learn from them.

Measured numbers are in [packages/ssr-comparison/COMPARISON.md](../packages/ssr-comparison/COMPARISON.md). The renderers do different work, so the numbers show cost, not which one is better.

## Sources and confidence

- **Lit SSR**: the lit.dev pages for overview, server usage, client usage, authoring, and DOM emulation. Lit SSR is a Labs package.
- **FAST**: the `@microsoft/fast-build` README (GitHub) and its npm registry metadata (v0.23.1). The npm website returned 403, so the registry was the fallback. The `@microsoft/fast-ssr` beta is covered by the benchmark and its own README.
- **WebUI**: the GitHub README and the WebUI start guide (v3.3.0). The reference pages for directives and components weren't read.
- **Stencil**: the v4.43 docs for server-side rendering and the hydrate app. The benchmark exercises the hydrate app directly.
- **wc-ssr**: the code in this repository.

Where a claim comes from the docs rather than from running the code, the text says so.

## At a glance

| | wc-ssr | Lit SSR | FAST SSR (`fast-ssr`) | FAST Build (`fast-build`) | WebUI (`webui`) | Stencil hydrate app |
|---|---|---|---|---|---|---|
| Status | Private, unpublished | Labs (experimental) | Deprecated beta | Current | Active development | Current |
| Input | Component bundle (IIFE) plus optional CEM | Lit templates and components | FAST templates and components | FAST declarative HTML (`<f-template>`) | HTML templates plus data | Stencil components |
| Runs component code | Yes, in a DOM shim inside QuickJS | Lit's own SSR code, with a minimal DOM | FAST's own SSR code, with a DOM shim | No. Renders compiled templates | No. Compiled templates with no JS on the server | Yes, in a DOM window per render |
| Output | Declarative Shadow DOM | DSD with `lit-part` markers | DSD from the template | DSD with `fe:` markers | Server-rendered HTML | DSD with `s-id`, `c-id`, `<!--t…-->` markers |
| Runtime | Node, Bun, Deno, Workers (wasm) | Node | Node | Node 22.18+ with a native addon | Rust, Node/Bun, C#, Python, Go | Node |
| Frameworks | Vanilla, Lit, FAST, Stencil, LWC | Lit | FAST | FAST declarative templates | WebUI templates | Stencil |
| Build step | Optional manifest; bundle the components | Usually none; Node conditional exports | Usually none | Compile artifacts ahead of time | `webui build` compiles templates | `dist-hydrate-script` output target |

## Lit SSR

**What it is.** A Lit Labs package that renders Lit templates and Lit components to strings in Node. It doesn't emulate the full DOM. It runs a minimal shim, and Lit's template format is what makes the output fast.

**APIs you call** (overview, server usage, and DOM emulation pages):

- `render(value, renderInfo?)` returns a `RenderResult`. It is a sync iterable that can contain promises.
- Consume the result with `collectResult()` (async), `collectResultSync()` (throws on a promise), or `RenderResultReadable` (a Node stream).
- `RenderInfo` options: `deferHydration`, and `elementRenderers` for custom element renderers.
- VM-module mode (`ModuleLoader` from `@lit-labs/ssr/lib/module-loader.js`) gives each request its own global scope. It needs `--experimental-vm-modules`.
- Client side: `hydrate()` from `@lit-labs/ssr-client` for standalone templates. For components, load `@lit-labs/ssr-client/lit-element-hydrate-support.js` before `lit` and before any component module.
- `isServer` exported from `lit`, for branching between server and browser code.

**Setup.** Node conditional exports (`"node"` condition) for packages that need different code on the server. Mark `lit` as external when bundling a published component. For browsers without declarative shadow DOM, use the `template-shadowroot` polyfill.

**What runs on the server.** The authoring page's table: on a Lit element, only `constructor`, `hasChanged`, `willUpdate`, and `render` run on the server. Among the standard lifecycle, `connectedCallback`, `firstUpdate`, and `updated` don't run. For directives, the constructor and `render` run. For reactive controllers, only the constructor runs.

**DOM support.** The DOM emulation page lists `Element` with partial `attributes` and `shadowRoot`, an empty `HTMLElement`, and `CustomElementRegistry` with `define` and `get`. Anything not listed isn't there.

**Limitations.**

- No async component work. `until()` yields only its placeholder, and async directives such as `asyncAppend()` produce nothing. The workaround is to fetch data before rendering and pass it as attributes or properties.
- Only Lit components that use shadow DOM are supported (issue 3080).
- Interop with other custom elements (`ElementRendererRegistry`) is still open.
- The VM-module mode is slower because the module graph is re-evaluated for each request.

## FAST SSR (`@microsoft/fast-ssr`, beta)

**What it is.** The older FAST server renderer. The package README now points to `fast-build` and `webui`, so treat this as deprecated. The benchmark still uses it and needs `@microsoft/fast-element` 2.x.

**APIs you call.** `fastSSR()` returns a `templateRenderer`, whose `render(template)` yields string chunks. The DOM shim is installed with `@microsoft/fast-ssr/install-dom-shim.js`.

**Limitations (from our measurements).** Imperative DOM work in `connectedCallback` fails: `this.shadowRoot.appendChild is not a function`. The renderer also needs `fast-element` 2.x.

## FAST Build (`@microsoft/fast-build`, v0.23.1)

**What it is.** The current FAST server renderer. It compiles FAST declarative HTML ahead of time into a JSON artifact, then renders that artifact with a Rust native addon. It doesn't run component JavaScript. Node 22.18 or later.

**APIs you call** (from the GitHub README):

- Build time: `compileServerArtifact(entry, templates)` returns bytes. `writeServerArtifact(path, { entry, templates }, { overwrite })` persists them. The CLI is `fast build` and `fast convert`, configured through `fast-build.config.json`.
- Render time: `loadNativeHost()`, then `new Program(artifactBytes, { maxOutputBytes, maxSteps, markersV2, dsd, attributeNameStrategy })`.
- The render methods are `renderEntryJson(state)`, `renderTemplateJson(state)`, `renderHostJson(name, state)`, and `renderShadowJson(name, state)`. State must be an unshared `Buffer` of strict UTF-8 JSON.
- Browser-side WASM helpers: `parse_f_templates`, `extract_template_slots`, `compose_f_template_styles`.

**Setup.** Each component is listed in config with its `tagName` and template file, and each file contains exactly one `<f-template name="…">`. Duplicate tag names are errors. Hydration markers default to the v3 form. Use `--markers_v2` for FAST Element 2.x clients.

**Limitations.**

- Components are declarative templates. Component classes don't run, so there is no `connectedCallback` to test.
- Bindings inside HTML comments aren't supported.
- Missing bindings render nothing. A missing attribute binding drops the attribute.
- Explicit `null` also drops an attribute. Known HTML boolean attributes bound to JSON booleans use presence and absence.
- The renderer is a native addon with a per-platform package. It isn't usable in browsers or in native-addon-free edge runtimes.
- DSD parsing needs Chrome or Edge 111+, Firefox 123+, or Safari 16.4+.

**Budgets.** `maxOutputBytes` and `maxSteps` are set when the program is created, and they reset on each request, including after a failure.

## WebUI (`@microsoft/webui`, v3.3.0)

**What it is.** A server-rendering framework built in Rust. It compiles HTML templates into protocol buffers at build time, and the runtime applies request data to those compiled templates. Interactive components are islands that hydrate over the server HTML. It has bindings for Node and Bun, Rust, C#, Python, and Go.

**Model.** Templates, data, and TypeScript for browser behavior. There is no JavaScript on the server.

**Limitations.** The project says it's still in active development and isn't accepting unsolicited pull requests. I didn't verify whether it can render arbitrary third-party custom element classes, which would need the reference docs.

## Stencil hydrate app (v4.43 docs, benchmark run)

**What it is.** Stencil's server renderer. The `dist-hydrate-script` output target generates a Node module with a DOM implementation, and the module runs Stencil components in it. Stencil says it does **not** use Puppeteer.

**APIs you call** (from the docs and the generated `index.d.ts`):

- `renderToString(html, options)` returns a promise of `{ html, diagnostics }`. `streamToString(html)` returns a readable stream.
- `hydrateDocument(document, options)` for a DOM document you already have. `createWindowFromHtml(template, id)` makes one.
- Options: `serializeShadowRoot` (`'declarative-shadow-dom'`, `'scoped'`, a per-tag mix, or `false`), `fullDocument`, `prettyHtml`, `beforeHydrate` and `afterHydrate` hooks, `removeScripts`, `timeout`, `maxHydrateCount`, `clientHydrateAnnotations`.

**Setup.** A `dist-hydrate-script` output target in `stencil.config.ts`. For framework integrations, `@stencil/ssr` with Vite, Next.js, or Remix, applied to React or Vue output targets. This benchmark uses the hydrate app directly.

**Limitations (from the docs).**

- The compiler approach resolves only static props. `prop={compute()}` isn't resolved.
- The runtime approach (Next.js only) can fail on nested components and on slots.
- Non-primitive props aren't resolved in SSR, so a function call that builds a data structure won't run.
- Cross-component state and context don't flow to children, because each component renders in isolation.
- Scoped styles repeat for each instance, unless the component is listed under `scoped`.
- Injected scoped styles appear after `<link rel="preconnect">`.

## wc-ssr, for reference

- Runs the real component code in a DOM shim inside QuickJS, with a fresh runtime per render. It doesn't depend on a framework's build step, only on a bundled IIFE.
- Two shims: minimal (about 0.25 ms for one element) and full (linkedom, about 9 ms on Lit). Tiers are chosen per document.
- Output is Declarative Shadow DOM with no framework markers. Client hydration is the page's choice: keep or replace.
- Limits: no async work beyond microtasks, JSON-only state, no streaming, and no per-request resource limits. See [docs/engine.md](engine.md).

## Measured cost (Apple M1 Pro, Node 24, 2026-12-01)

Median ms per render from [COMPARISON.md](../packages/ssr-comparison/COMPARISON.md):

| Renderer | 1 element | 50 elements | Output bytes (1 / 50) |
|---|---:|---:|---|
| Lit SSR | 0.01 | 0.14 | 293 / 14738 |
| FAST SSR | 0.03 | 0.53 | 116 / 5813 |
| Stencil hydrate app | 0.15 | 1.25 | 174 / 8913 |
| FAST Build | 0.00 | 0.01 | 110 / 5513 |
| wc-ssr (Lit component) | 9.42 | 17.4 | 184 / 9213 |
| wc-ssr (FAST component) | 10.6 | 16.4 | 104 / 5213 |

The rows differ in what they do. FAST Build renders a template with no component code, so its row is a floor. The gap between the template-based renderers and wc-ssr is the cost of running the real component code in a DOM.

## What we can learn

1. **Running the component code costs a DOM, and every implementation pays for it differently.** Lit and FAST avoid the DOM and are roughly 300 to 1000 times faster on one element. Stencil creates a DOM window per render. wc-ssr runs the code in a DOM shim inside QuickJS. The trade-off is that wc-ssr supports more components (imperative DOM work, Vanilla components), and its cost is in the shim. That's why our numbers are high.
2. **Lit's VM-module mode confirms our isolation design.** Lit documents the same trade-off we chose: one shared global registry is fast but leaks state between requests, and a per-request context isolates state at a cost. We didn't benchmark Lit's VM mode. Our own fresh-runtime cost is about 9 ms per Lit render, mostly shim load. Keep isolation as the default.
3. **Lit publishes a table of which lifecycle callbacks run on the server.** We run more of them, but nobody reading our docs can tell which ones. A table like that in `docs/engine.md` would make the behavior testable.
4. **FAST Build compiles ahead of time and enforces budgets.** It compiles to an artifact at build time, and its render limits are `maxOutputBytes` and `maxSteps`. Our engine compiles on first use per process and has no limits at all.
5. **Stencil gives the page a choice of serialization per tag.** `serializeShadowRoot` lets a component render as a DSD shadow root or as a scoped light-DOM tree with one stylesheet. That fixes the repeated-styles problem that `docs/engine.md` lists as not covered.
6. **Stencil passes non-JSON data through hooks.** `beforeHydrate` can set a `Map` on an element before render. Our state is JSON-only.
7. **Streaming is standard.** Lit's `RenderResultReadable` and Stencil's `streamToString` both produce output as they go. Our render returns one string.
8. **Async work is a known gap everywhere.** Lit says so directly. Stencil's compiler approach avoids it by requiring static prop values. wc-ssr drains microtasks and nothing else.

## Improvements for our packages

Ordered by value and risk. Each one has evidence in this repo.

**1. Add render budgets (done).** Shipped with a 5 s time limit and a 64 MiB memory limit, both configurable and on by default. Covered by `tests/limits.test.mjs`. The engine sets no QuickJS limits. We tested a component whose `connectedCallback` loops forever: the render never returned, and the process only stopped when our 5-second test killed it (`tmp/hang-probe.mjs`). rquickjs exposes `set_interrupt_handler`, `set_memory_limit`, and `set_max_stack_size`, and FAST Build exposes step and output budgets. Add a deadline checked from the interrupt handler, a memory limit, and a stack-size limit, each returning an `SsrError`. Because every render gets a fresh runtime, the limits don't carry over between renders. The stack-overflow case is already caught, so the new work is mainly the loop and memory cases. The memory case is untested.

**2. Document the server lifecycle and the async boundary (done).** The table is in [docs/engine.md](engine.md#server-lifecycle-and-async-work), pinned by `tests/lifecycle.test.mjs`. The probe found that `setTimeout` was undefined on the minimal tier, so a component that called it failed the render. The minimal tier now defines the timer functions too, and the callbacks never fire, as on the full tier. Publish a table like Lit's for wc-ssr. Include what runs (`connectedCallback`, `attributeChangedCallback`, microtasks) and what doesn't (timers, `fetch`, anything that waits on the network). Add a test that pins the timer and fetch behavior, so the docs can't drift.

**3. Ship precompiled bytecode (done).** The shim is precompiled into the wasm, and `compileComponents` plus `createSsr({ artifact })` skip the bundle's compile step. A first render in a fresh process dropped from 55 ms to 35 ms for Lit, and from 76 ms to 38 ms for LWC. Original analysis: The engine compiles the shim and component bundle the first time it sees them in each process, and that compile is inside the cold-render cost: 81 to 93 ms on the full tier, against about 9 to 17 ms warm. FAST Build's model is to compile at build time and load at runtime. An optional `artifact` field on `createSsr` (allowed as an additive change) would let a deploy ship the compiled bytes. The biggest win is in Workers and other short-lived isolates, where every cold start pays the compile. Measure a fresh Worker isolate before and after.

**4. Add per-tag serialization modes (medium value, higher cost).** Stencil's mixed `serializeShadowRoot` shows a path for repeated styles. It changes output and needs an API decision, so it should wait until we have a real page where style duplication costs bytes. The 50-element Lit page is 9213 bytes, mostly markup, so that case isn't clear yet.

**5. Stream the output (medium value, higher cost).** `rewrite_str` returns a string. lol_html can write output incrementally, and each element renders as its own call, so a streaming API is feasible. It helps time to first byte on large pages. It's a new public API, so it needs a design pass.

**6. Consider a `deferHydration` option (low value).** Lit's top-level `defer-hydration` attribute keeps an element from auto-hydrating. It could replace some of the replace-mode script. Only worth doing if a real page needs it.

**What not to copy.** Stencil's `s-id`/`c-id` markers and Lit's `lit-part` markers exist for their own client runtimes. wc-ssr deliberately emits no framework markers. Keep that.

## Open questions

- Does WebUI render third-party custom element classes? That decides whether it belongs in the benchmark. The reference pages would answer it.
- Does `fast-build`'s v3 hydration marker format match what FAST's current client expects? We benchmarked it for output size and speed only, not for hydration.
- `@microsoft/fast-build` 0.23.1 was published on 2026-11-30, and pnpm's minimum release age blocks it (see the benchmark notes). Before we depend on it beyond the benchmark, check its release history.
