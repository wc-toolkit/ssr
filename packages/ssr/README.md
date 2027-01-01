# @wc-toolkit/ssr

Server-side rendering for Web Components. It renders declared custom elements to Declarative Shadow DOM so their markup is present before the browser runs JavaScript.

The renderer runs component bundles in a WebAssembly sandbox. It supports plain custom elements, Lit, FAST, Stencil, LWC, and tested fixtures for Preact, Svelte, Solid, and Vue. Runtimes include Node, Bun, Deno, and edge workers.

> **Alpha.** The API may change before 1.0.

## Choose a setup

| Your situation | Start here |
| --- | --- |
| Your component library exports an SSR entry | [Use the library preset](../../docs/library-presets.md) |
| Existing app, no library preset | [Existing-app setup](../../docs/agent-setup.md) and [framework recipes](../../docs/frameworks.md#server-frameworks) |
| New standalone Node server | [Quick start](../../README.md#quick-start) |
| Building a server component bundle | [Bundle and CLI guide](../../docs/component-bundles.md) |
| Deploying to an edge runtime | [Edge framework recipes](../../docs/frameworks.md#cloudflare-workers) |

## Install

```sh
npm install @wc-toolkit/ssr
```

To build a server component bundle with `wc-ssr build`, also install esbuild:

```sh
npm install -D esbuild
```

The renderer needs one IIFE component bundle that calls `customElements.define`. An SSR manifest is optional. Without one, all registered elements render on the full tier as a compatibility-first fallback. With one, only listed tags render, using their per-element metadata. A Custom Elements Manifest is not an SSR manifest.

## Render a page

Create the renderer once at startup and reuse it. On Node, the package loads its bundled wasm automatically.

```js
import { createSsr } from "@wc-toolkit/ssr";

// set up the SSR renderer
const ssr = await createSsr({ components, manifest });

// parse the page's HTML and hydrate the custom elements with declarative shadow DOM
const html = ssr.render(pageHtml);
```

State is keyed by tag name and applies to every instance of that tag in one render. It can also be set as a default on `createSsr` and overridden for an individual render.

## Render a framework response

Use `renderResponse` from `@wc-toolkit/ssr/middleware` when a framework gives you a completed `Response`:

```js
import { renderResponse } from "@wc-toolkit/ssr/middleware";

return renderResponse(ssr, response);
```

It rewrites HTML responses, passes other response types through, and removes stale representation headers. It buffers the full HTML body, so it is not suitable for streaming responses. Framework-specific hooks are in the [framework guide](../../docs/frameworks.md).

## API at a glance

| Import | Main exports | Use it for |
| --- | --- | --- |
| `@wc-toolkit/ssr` | `createSsr`, `createPreset`, `compileComponents`, `hydrationScript`, `SsrError` | Rendering and library presets |
| `@wc-toolkit/ssr/middleware` | `renderResponse`, `solidStartMiddleware`, `nitroRenderHook`, `eleventyTransform` | Framework response hooks |
| `@wc-toolkit/ssr/build` | `buildServerComponents`, `buildArtifact`, `wcSsrEsbuildPlugin` | esbuild and build helpers |
| `@wc-toolkit/ssr/vite` | `wcSsrVitePlugin` | Vite server builds |
| `@wc-toolkit/ssr/webpack` | `WcSsrWebpackPlugin` | webpack server builds |
| `@wc-toolkit/ssr/wasm` | the wasm module | Runtimes that load wasm explicitly |

## Options

| Option | What it does |
| --- | --- |
| `components` | IIFE component bundle. Required unless `artifact` is given. |
| `artifact` | Precompiled `Uint8Array` from `compileComponents` or `wc-ssr artifact`. Pass instead of `components`, not with it. |
| `manifest` | SSR metadata object or JSON string. Without one, all registered elements use the full tier. |
| `state` | Default props, keyed by tag name. Override per render with `render(html, { state })`. |
| `limits` | Per-render limits. Defaults are 5 seconds and 64 MiB; set either limit to `false` to disable it. |
| `onWarning` | Callback for elements omitted from a supplied manifest. Defaults to `console.warn`; pass `false` to silence it. |
| `wasm` | Optional in Node. Required in edge runtimes; accepts a `WebAssembly.Module`, bytes, or a promise for either. |

Errors are thrown as `SsrError`. The manifest is parsed once when `createSsr` runs; create a new renderer to use changed metadata.

### `state`

`state` supplies JavaScript properties to custom elements during the server render. The renderer assigns them to each element before its lifecycle/render callbacks run. Use it for values that HTML attributes can’t conveniently carry, such as arrays or objects.

```js
import { createSsr } from "@wc-toolkit/ssr";

const ssr = await createSsr({ components, manifest });
const html = ssr.render(pageHtml, {
  state: { "my-card": { items: ["a", "b"] } },
});
```

State is keyed by tag, so the same properties go to every `<my-card>` in that render; it can’t give separate instances different state. Per-render state replaces—not merges with—createSsr’s default state. Values must be JSON-serializable.

## Resource limits

Each render has a 5-second time limit and a 64 MiB memory limit by default. The time limit includes loading the component bundle. A limit failure throws `SsrError`; the next render starts with a fresh runtime. Set either limit to `false` to disable it.

These limits apply to the render runtime, not the wasm module's own memory growth or host-side work.

## CLI

The `wc-ssr` command handles the common build and diagnostic tasks:

```sh
npx wc-ssr init                 # scaffold a standalone starter project
npx wc-ssr build wc/components.js # bundle components and precompile an artifact
npx wc-ssr artifact dist/components.js # precompile an existing IIFE bundle
npx wc-ssr doctor --html page.html # check the default manifest/bundle and render this page
```

`init` detects the package manager and adds scripts without replacing existing ones. The full options and bundler plugins are in the [bundle and CLI guide](../../docs/component-bundles.md).

## Precompiled components

Compiling the bundle once at build time reduces first-render work. `buildArtifact` is the Node helper; `compileComponents({ wasm, components })` works in other runtimes. Artifacts are trusted build output, not user input, and must be rebuilt after upgrading `@wc-toolkit/ssr`.

See [precompilation details](../../docs/component-bundles.md#use-a-bundle-from-another-build).

## Wasm path

Node loads wasm from the package automatically. Bundled servers and edge runtimes may need to import wasm through their bundler and pass it as `wasm`; avoid resolving it relative to a relocated server bundle. See the [runtime and framework recipes](../../docs/frameworks.md#nitro-and-bundled-servers).

## Hydration

This engine renders the server markup but does not emit the framework-specific markers needed for full Lit or Stencil hydration. Choose how the client handles the Declarative Shadow DOM:

- **`auto`**: clears server roots when the manifest lists Lit or Stencil elements.
- **`keep`**: preserves markup; Lit and Stencil may append duplicate content.
- **`replace`**: clears each declarative shadow root before the client component runs.

`hydrationScript({ manifest, mode })` returns the script; `createPreset({ ..., hydration })` exposes it through `head()`. See [Hydration](../../docs/hydration.md) for placement and caveats.

## Rendering tiers and limits

With a manifest, per-element metadata selects `client-only`, `minimal`, or `full` rendering. One full-tier component makes the whole page use the full DOM shim. Without a manifest, the renderer uses full tier for all registered elements. Add a manifest to restrict rendering and tune per-element tiers; this costs about 9 ms per render on the full tier versus about 0.25 ms on minimal. See the [manifest guide](../../docs/manifest.md).

Server renders do not deliver events, run timers, or fetch data. Fetch request data first and pass serializable props through `state`. `Intl` currently supports `NumberFormat`, not date/time formatting. See [known limits](../../docs/limits.md).

## Further guides

- [Component bundles and build tools](../../docs/component-bundles.md)
- [Library presets](../../docs/library-presets.md)
- [Framework integrations and runnable examples](../../docs/frameworks.md)
- [Manifest generation](../../docs/manifest.md)
- [Hydration](../../docs/hydration.md)
- [Renderer details and workarounds](../../docs/engine.md)
