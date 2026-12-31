# @wc-toolkit/ssr

Server-side rendering for Web Components. It renders each declared custom element to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the page shows the component's markup before any JavaScript runs.

The renderer is framework-agnostic. It runs your component bundle in a sandboxed JavaScript engine compiled to WebAssembly, and it reads an optional SSR manifest to decide how each component is rendered. It works with Lit, FAST, Stencil, LWC, and plain custom elements. The package has no runtime dependencies and runs on Node, Bun, Deno, and edge runtimes such as Cloudflare Workers.

## Install

```sh
npm install @wc-toolkit/ssr
```

You also need your components, bundled as one IIFE script that calls `customElements.define`. The quickest way is `npx wc-ssr build wc/components.js`, which bundles with esbuild, writes the server bundle and artifact to `dist/`, and runs the checks. Any bundler that can emit an IIFE works too, with a plugin for Vite, webpack, or esbuild (see [Vite](#vite)).

An SSR manifest (`ssr-manifest.json`) is optional. It is a JSON object from tag name to that element's metadata. Without one, every element the components define renders as `minimal`. A manifest adds per-element metadata: full-tier rendering, nested dependencies, light DOM and ancestor access. It also limits rendering to the elements it lists. Generate it with [`@wc-toolkit/cem-ssr-metadata`](../cem-ssr-metadata/README.md), or write it by hand. A Custom Elements Manifest carries no SSR metadata, so it can't be passed here.

## Public API at a glance

Each import path has one job. The table lists everything each path exports.

| Import | Exports | Use it for |
| --- | --- | --- |
| `@wc-toolkit/ssr` | `createSsr`, `createPreset`, `compileComponents`, `hydrationScript`, `clearServerShadowRootsScript`, `SsrError` | Rendering pages and libraries |
| `@wc-toolkit/ssr/build` | `buildServerComponents`, `buildArtifact`, `wcSsrEsbuildPlugin` | esbuild, and what `wc-ssr build` runs |
| `@wc-toolkit/ssr/vite` | `wcSsrVitePlugin` | Vite server builds |
| `@wc-toolkit/ssr/webpack` | `WcSsrWebpackPlugin` | webpack server builds |
| `@wc-toolkit/ssr/middleware` | `renderResponse`, `solidStartMiddleware`, `nitroRenderHook`, `eleventyTransform` | Framework hooks |
| `@wc-toolkit/ssr/wasm` | the renderer module | Edge runtimes that load wasm themselves |

The `wc-ssr` command covers the common cases without any of these imports: `init`, `build`, `artifact`, and `doctor`.

## Render a page

```js
import { createSsr } from "@wc-toolkit/ssr";

const ssr = await createSsr({
  components: componentBundleJs, // IIFE that calls customElements.define
  manifest: manifestJson, // optional: object or JSON string
  state: { "my-card": { items: ["a"] } }, // optional props, keyed by tag name
});

const html = ssr.render(pageHtml);
```

`createSsr` returns a `ProfiledSsr`. Use `render` in production. `renderProfiled` returns the same HTML plus timings for diagnosis, and adds overhead.

`render(html, { state })` overrides the default state for one render. State is keyed by tag name and applies to every instance of that tag in the render.

### Options

| Option       | Type                                                          | Notes                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components` | `string`                                                      | The bundled component JavaScript. Required unless `artifact` is given.                                                                                                                                             |
| `artifact`   | `Uint8Array`                                                  | A bundle from `compileComponents`. Skips compiling the source on the first render. See [Precompiled components](#precompiled-components).                                                                          |
| `manifest`   | `object` or `string`                                          | Optional. Without it, every element the components define renders as `minimal`. With it, only the elements it lists are rendered.                                                                                   |
| `state`      | `Record<string, unknown>`                                     | Default props keyed by tag name. Applied to every instance of that element; a render can override them.                                                                                                                                                 |
| `limits`     | `{ timeoutMs, memoryBytes }`                                  | Optional. Caps each render's time and memory. Defaults: `5000` ms and 64 MiB; set either to `false` to disable it. See [Resource limits](#resource-limits).                                                         |
| `onWarning`  | `(message) => void` or `false`                                | Optional. Called once per tag a render leaves for the client because the manifest doesn't list it. Defaults to `console.warn`. `false` turns it off. Has no effect without a manifest. |
| `wasm`       | `WebAssembly.Module`, `BufferSource`, or a promise for either | Optional in Node, where the bundled module is loaded for you (`dist/node.js`). Required on edge runtimes, which cannot read files. Pass a `WebAssembly.Module` on those runtimes if they cannot compile from bytes. |

Errors from the renderer are thrown as `SsrError`. When a manifest is given, a render that finds an element the manifest doesn't list warns once per tag, because that element is left for the client. See `onWarning`. The manifest is parsed once, when `createSsr` is called, so a manifest that doesn't parse makes `createSsr` throw. Later changes to the manifest object have no effect; call `createSsr` again to use a new one.

### Resource limits

Each render has a time limit and a memory limit, so a component that loops forever or allocates without bound fails the render instead of blocking the server:

```js
const ssr = await createSsr({
  components: componentBundleJs,
  limits: { timeoutMs: 5000, memoryBytes: 64 * 1024 * 1024 }, // these are the defaults
});
```

- `timeoutMs`: the longest one render may run, in milliseconds. Default `5000`. The limit also covers loading the component bundle.
- `memoryBytes`: the most memory one render may allocate, in bytes. Default 64 MiB. The benchmark pages use about 4 to 8 MiB.
- Set either to `false` to turn that limit off.

A render that hits a limit throws `SsrError` with a message such as `render exceeded the time limit of 5000 ms`. The next render starts with a fresh runtime, so it isn't affected.

Limits don't cover the wasm module's own memory growth, or a loop inside the host. Stack overflow is caught separately and reported as `Maximum call stack size exceeded`.

## Precompiled components

The first render in a process compiles the component bundle. To skip that, compile it once, at build time, and load the artifact at startup instead of the source.

On Node, `buildArtifact` from `@wc-toolkit/ssr/build` does the build step. Run it after your bundler writes the components file:

```js
// build script
import { buildArtifact } from "@wc-toolkit/ssr/build";
await buildArtifact({ input: "dist/components.js", output: "dist/components.wcssr" });

// server startup
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
const artifact = await readFile("dist/components.wcssr");
const ssr = await createSsr({ artifact, manifest: manifestJson });
```

On other runtimes, call `compileComponents({ wasm, components })` at build time and store the bytes yourself. It returns a `Uint8Array`.

- Pass `components` or `artifact`, not both.
- An artifact holds bytecode for one `@wc-toolkit/ssr` build. Loading one from another build throws `SsrError`. After an upgrade, rebuild the artifact.
- Treat an artifact as build output, like the wasm itself. QuickJS trusts bytecode it loads, so never accept an artifact from a request or a user.
- A render still runs the bundle's code in a fresh runtime. The artifact only removes the compile step.

### Init

`wc-ssr init` writes a starter component (`wc/components.js`), a starter server (`server.mjs`), and the build config for the bundler you use. Use `--bundler none` (the default), `vite`, `webpack`, or `esbuild`. It adds `ssr:build` and `ssr:start` scripts to `package.json` and keeps any scripts you already have. A file that already exists is kept unless you pass `--force`. The suggested install and run commands follow the `packageManager` field or existing lockfile, falling back to npm.

```sh
npx wc-ssr init --bundler vite
```

### Build command

`wc-ssr build` bundles the components for the server and compiles the artifact in one step. It uses esbuild, which is an optional peer dependency, to bundle the entry as an IIFE. The entry must be JavaScript. Components written in `.svelte`, `.vue`, or another format need to be compiled first, with their framework's compiler, and the compiled JavaScript is the entry:

```sh
npx wc-ssr build wc/components.js --out-dir dist
```

It writes `dist/ssr-components.js` (the server bundle) and `dist/ssr-components.wcssr` (the artifact). If `ssr-manifest.json` is in the working directory, the build turns on Lit's `isServer` alias when the manifest lists a Lit element, and runs the doctor afterward. Pass `--lit` to turn the alias on without a manifest. The same steps are available from code as `buildServerComponents` in `@wc-toolkit/ssr/build`.

### Artifact from another build

If your build tool already writes the server bundle, use `wc-ssr artifact` to compile it, without esbuild:

```sh
npx wc-ssr artifact dist/ssr-components.js --out-dir dist
```

The bundle must be a single IIFE that calls `customElements.define`. Vite's library mode produces that with `build.lib.formats: ["iife"]`, a `build.lib.name`, and a `fileName` function that returns the output name. [`examples/vite-components`](../../examples/vite-components) shows the full setup, with the Lit `isServer` alias written as a Vite plugin. The command writes `ssr-components.wcssr` to `--out-dir` and runs the doctor if a manifest is in the working directory.

### Vite

`wcSsrVitePlugin` from `@wc-toolkit/ssr/vite` does the server-build steps inside a Vite config. It replaces Lit's `is-server` module with one that sets the flag to true, and after the bundle is written it compiles `ssr-components.wcssr` next to it and runs the doctor on `ssr-manifest.json` if one is in the project root:

```js
// vite.server.config.js
import { resolve } from "node:path";
import { defineConfig } from "vite";
import { wcSsrVitePlugin } from "@wc-toolkit/ssr/vite";

export default defineConfig({
  plugins: [wcSsrVitePlugin()],
  build: {
    outDir: "dist",
    lib: {
      entry: resolve(import.meta.dirname, "wc/components.js"),
      name: "components",
      formats: ["iife"],
      fileName: () => "ssr-components.js",
    },
  },
});
```

Use it in a config that builds only the server bundle. The plugin needs one output chunk, so the components entry must not use dynamic imports, and the build must write only the IIFE format. Options: `lit` (default `true`), `artifact` (default `true`), and `manifest` (default `"ssr-manifest.json"`). The doctor's errors fail the build. [`examples/vite-components`](../../examples/vite-components) uses the plugin.

### webpack

`WcSsrWebpackPlugin` from `@wc-toolkit/ssr/webpack` does the same server-build steps in a webpack config. It replaces Lit's `is-server` module, and after the build it emits `ssr-components.wcssr` and reports the doctor's findings:

```js
// webpack.server.config.mjs
import { resolve } from "node:path";
import webpack from "webpack";
import { WcSsrWebpackPlugin } from "@wc-toolkit/ssr/webpack";

export default {
  mode: "production",
  target: "web",
  entry: resolve(import.meta.dirname, "wc/components.js"),
  output: {
    path: resolve(import.meta.dirname, "dist"),
    filename: "ssr-components.js",
    library: { type: "var", name: "components" },
  },
  optimization: { splitChunks: false, runtimeChunk: false },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }), new WcSsrWebpackPlugin()],
};
```

The build must emit one JavaScript file. The plugin fails it otherwise, so keep `LimitChunkCountPlugin` and avoid dynamic imports in the components entry. Options: `lit`, `artifact`, and `manifest`, as for the Vite plugin. [`examples/webpack-components`](../../examples/webpack-components) uses it.

### Browser global stubs

A component often uses a browser global that the renderer doesn't provide, such as `matchMedia`. Code that reaches one throws during the render. The build fixes the common cases. For each browser global the bundle uses that the tier doesn't provide, `wc-ssr build`, the Vite plugin, and the webpack plugin prepend a stub, if one exists, and report the rest:

```js
if (typeof matchMedia === "undefined") globalThis.matchMedia = (query) => ({ matches: false, ... });
```

The stubs are a short, curated list: `matchMedia`, `getComputedStyle`, `requestIdleCallback`, `cancelIdleCallback`, `scrollTo`, `scrollBy`, `alert`, `confirm`, and `prompt`. Each one returns the least misleading value, and none of them simulates browser behavior that a render can't reproduce. A stub is only set when the global is still undefined, so a polyfill that the bundle or the page defines wins. A global with no stub is reported, and it still throws when its code runs. The doctor counts a global the bundle assigns itself as defined.

Turn the stubs off with `stubs: false` on `buildServerComponents` or the plugin options. Stubs apply only to globals the tier doesn't provide, so a bundle that uses none is unchanged.

### esbuild

`wcSsrEsbuildPlugin` from `@wc-toolkit/ssr/build` does the same server-build steps in an esbuild build that you run yourself. It sets Lit's `isServer` flag, stubs the browser globals the tier doesn't provide, writes `<bundle name>.wcssr`, and runs the doctor. Doctor errors and artifact failures fail the build. Its warnings come back as esbuild warnings.

```js
import { build } from "esbuild";
import { wcSsrEsbuildPlugin } from "@wc-toolkit/ssr/build";

await build({
  entryPoints: ["wc/components.js"],
  bundle: true,
  format: "iife",
  outfile: "dist/ssr-components.js",
  plugins: [wcSsrEsbuildPlugin()],
});
```

The build must write one file: use `outfile`, not `outdir`, and leave `write` on. Options: `lit`, `artifact`, `manifest`, and `stubs`, with the same defaults as the other plugins.

### Doctor

`wc-ssr doctor` checks the manifest, the server bundle, and optionally a page, and reports what it finds:

```sh
npx wc-ssr doctor --manifest ssr-manifest.json --components dist/ssr-components.js --html page.html
```

It reports manifest tags that the bundle doesn't define, bundle tags that the manifest doesn't list (they render on the client), the full-tier cost, and a page that doesn't render. It also reads the bundle for browser globals it uses, such as `matchMedia` or `IntersectionObserver`, and reports the ones that the tier doesn't provide. The tier is the full tier when the manifest has any full-tier element, and the minimal tier otherwise. The provided globals are measured from the renderer, so the report matches what a render can see. The scan reads code, so it can flag a reference on a path that never runs; it doesn't run the component. It exits 1 on an error. `wc-ssr build` runs the same checks on the manifest in the working directory, so a manifest problem shows up at build time.

## Wasm path

Node loads `ssr_wasm.wasm` from the package automatically. On edge runtimes, pass the module yourself, and resolve it through the bundler (wrangler's `CompiledWasm` rule, for example), not a relative path. Bundlers that move the server code can break a relative path.

Import component sources as text (`?raw` in Vite, or your bundler's text loader). Reading them from disk at runtime has the same relative-path problem.

## Component bundles

Bundle the components you render for the server, not for the browser alone. Lit reads a flag, `isServer`, which is `false` in browser builds. Components from libraries such as Web Awesome guard browser-only code with `if (isServer) return;`. In a browser build that guard does not protect them, so their browser-only calls (such as `getContext`) fail during the render.

For a Lit server bundle, use `wc-ssr build --lit` (below), or add `wcSsrEsbuildPlugin()` from `@wc-toolkit/ssr/build` to an esbuild build, which sets the flag by default. Both replace `lit-html/is-server.js` with a module that exports `isServer = true`. Other bundlers can alias that module the same way.

This changes only the flag, not Lit's rendering. The static analyzer recognizes these guards, so the components keep their `full` or `minimal` tier.

## Framework middleware

Import from `@wc-toolkit/ssr/middleware`:

- `renderResponse(ssr, response)`: rewrites the HTML of a response. Every framework hook uses it. The [framework guide](../../docs/frameworks.md) has the one-line hook for each framework (Astro, SvelteKit, Next.js, and TanStack Start).
- `solidStartMiddleware(ssr)`: an entry in SolidStart's `createMiddleware([...])`.
- `nitroRenderHook(ssr)`: `nitroApp.hooks.hook("render:response", nitroRenderHook(ssr))` for Nuxt and other Nitro apps.
- `eleventyTransform(ssr)`: `eleventyConfig.addTransform("ssr", eleventyTransform(ssr))`. Renders `.html` outputs only.

`renderResponse(ssr, response, { state })` accepts per-response state, overriding the renderer's default for this response. State is keyed by tag and applied to every instance of that tag. `renderResponse` and `solidStartMiddleware` buffer the complete HTML body, so they are not suitable for streaming responses. When these helpers rewrite a response, they remove stale representation headers such as `content-length`, `content-encoding`, `content-range`, `etag`, and `last-modified`.

Next.js middleware cannot rewrite the body of a page that Next renders itself. Serve the page from a route handler and pass its response to `renderResponse`.

```js
// Astro: src/middleware.js
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/ssr";
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import components from "./components/counter.js?raw";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/ssr/wasm"));
const ssr = await createSsr({ wasm, components, manifest });
export const onRequest = async (context, next) => renderResponse(ssr, await next());
```

## Edge runtimes

Workers and Vercel Edge Functions do not compile WebAssembly from bytes. Pass the module the bundler provides:

```js
import { createSsr } from "@wc-toolkit/ssr";
import wasmModule from "./ssr_wasm.wasm"; // wrangler: [[rules]] type = "CompiledWasm"
import components from "./components.txt"; // wrangler: [[rules]] type = "Text"

const ssrPromise = createSsr({ wasm: wasmModule, manifest, components }); // await once, then reuse
```

On Vercel Edge Functions, import the module with the `?module` suffix (`import wasmModule from "./ssr_wasm.wasm?module"`) and pass it the same way.

`createSsr` accepts a `WebAssembly.Module`, bytes, or a promise for either. See [`examples/worker`](../../examples/worker/README.md) and [`examples/vercel-edge`](../../examples/vercel-edge/README.md).

## Component library presets

A component library can ship its own preset, so users import one function instead of wiring the wasm, bundle, and manifest themselves. `createPreset` takes the same options as `createSsr`, minus `state`:

```js
// my-lib/ssr.js: the library's Node entry
import { readFileSync } from "node:fs";
import { createPreset } from "@wc-toolkit/ssr";
import manifest from "./ssr-manifest.json" with { type: "json" };

const components = readFileSync(new URL("./index.js", import.meta.url), "utf8");
export const { renderPage, head, middleware } = createPreset({ components, manifest });
```

```js
// user code
import { renderPage } from "my-lib/ssr";
const html = await renderPage(pageHtml, options);
```

The preset returns:

- `renderPage(html, { state, wasm })`: renders the page. `state` is per render. `wasm` overrides the preset's module for one render.
- `getSsr(wasm?)`: the underlying `ProfiledSsr`, created on first use.
- `head()`: the hydration script for the page head, chosen by the preset's `hydration` option (see [Hydration](#hydration)).
- `middleware.response(response, { wasm, state })`: rewrites an HTML response, as in `renderResponse`; `state` is per response.

Renderers are cached per `wasm` module, so a second module gets its own renderer instead of reusing the first. Pass the same module object each time, or the cache will not hit. A renderer that fails to create (for example, invalid options) is not cached, so the next call tries again.

On Node, the main entry requires `wasm`, and the bundled module is used when it's omitted. On edge runtimes, pass the module the bundler provides. See [`examples/ui-components`](../../examples/ui-components) for a library with a Node entry and an edge entry (`ssr-edge.js`, which takes the bundle and wasm from the app).

Ship the components as a string module, not as a file the entry reads at runtime. A bundled server (Nitro, Vercel, SvelteKit adapters, Workers) can move or inline code, so `readFile(new URL("./index.js", import.meta.url))` breaks. `examples/ui-components/build.mjs` bundles the components to `dist/ssr-components.js`, which exports the string, and the Node entry imports it.

The bundled wasm default on Node is still loaded from the package's own path. It has the same caveat, so bundled servers should pass `wasm` explicitly (see [Wasm path](#wasm-path)).

### Using a preset in a framework

`renderPage` and `middleware.response` are async and take no renderer, so they work in any handler that has a `Request` or `Response`. `renderResponse` takes a renderer, so pass it `await getSsr()` once, at module level or in a lazy handler:

```js
// Astro: src/middleware.js
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "my-lib/ssr";

const ssr = await getSsr();
export const onRequest = async (context, next) => renderResponse(ssr, await next());
```

```js
// SvelteKit: src/hooks.server.ts
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "my-lib/ssr";

const ssrPromise = getSsr();
export const handle = async ({ event, resolve }) => renderResponse(await ssrPromise, await resolve(event));
```

```js
// Nuxt (Nitro): server/plugins/ssr.ts
import { nitroRenderHook } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "my-lib/ssr";

export default defineNitroPlugin(async (nitroApp) => {
  nitroApp.hooks.hook("render:response", nitroRenderHook(await getSsr()));
});
```

```js
// Next.js route handler: app/page/route.js
import { middleware } from "my-lib/ssr";

export const GET = async (request) => middleware.response(await fetchPage(request));
```

```js
// Eleventy: eleventy.config.mjs
import { eleventyTransform } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "my-lib/ssr";

export default async function (eleventyConfig) {
  eleventyConfig.addTransform("ssr", eleventyTransform(await getSsr()));
}
```

On edge runtimes, the library's edge entry wraps `createPreset` and takes the bundler's wasm and component module. Each request calls `renderPage`:

```js
// Cloudflare Worker, Vercel Edge, or AWS Lambda
import { createEdgePreset } from "my-lib/ssr-edge";

const { renderPage } = createEdgePreset({ wasm: wasmModule, components });
```

`head()` returns the hydration script, or `""` when none is needed. Put it in the page's `<head>` or immediately before the client bundle `<script>` tags, whichever your framework's template exposes, so it runs before the components render.

## Hydration

The server markup is correct, but what the client bundle does with it is a page decision. `hydrationScript` returns the script for a page, and a preset's `head()` returns the same script:

```js
import { hydrationScript } from "@wc-toolkit/ssr";

const script = hydrationScript({ manifest }); // mode: "auto" by default
```

The modes:

- **`auto`** (default): the replace script when the manifest lists a Lit or Stencil element, and `""` otherwise.
- **`keep`**: `""`. The server markup stays. FAST and LWC components keep it. Components that re-render on connect replace it, and Lit and Stencil append a second copy.
- **`replace`**: `clearServerShadowRootsScript`. It empties each declarative shadow root, so each component renders once. The server content shows until the bundles run, so the props in `state` must match what the client renders.

Presets take the same choice as `hydration`: `createPreset({ ..., hydration: "keep" })`. Lit and Stencil also have their own hydration builds, but this engine does not emit their hydration markers.

Place the script before the client bundles. Load the component bundle after the markup, at the end of `<body>`. If it runs first, each component attaches its shadow root before the parser reaches the server's `<template shadowrootmode>`, and the browser discards the server's copy. Components that create their shadow root in `connectedCallback` should reuse an existing one: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`.

## Framework status

| Framework | Status                       | Notes                                                                     |
| --------- | ---------------------------- | ------------------------------------------------------------------------- |
| Vanilla   | Works, minimal and full tier |                                                                           |
| Lit       | Works, full tier             | Client bundle duplicates the server render unless you use replace mode.   |
| FAST      | Works, full tier             | Hydrates in keep mode once the component sets `start` in its constructor. |
| Stencil   | Works, full tier             | Build with Stencil's `dist-custom-elements` target.                       |
| LWC       | Works, full tier             | Build with `@lwc/rollup-plugin` with synthetic shadow disabled.           |
| Preact    | Works, full tier (fixture)   | The plugins set `domComplexity: "full"`. The minimal tier lacks `CustomEvent`.         |
| Svelte    | Works, full tier (fixture)   | Compile with `customElement: true`, and declare the elements with the cem-generator Svelte plugin. The full tier is set automatically. |
| Solid     | Works, full tier (fixture)   | Built with `solid-element`. The plugins set `domComplexity: "full"`.                  |
| Vue       | Works, full tier (fixture)   | Built with `defineCustomElement`. The plugins set `domComplexity: "full"`.            |
| Angular Elements | Not yet               | Connects without errors, but renders nothing on the server.               |

## Rendering tiers and metadata

Each component's SSR metadata chooses its rendering tier:

- `client-only`: left untouched.
- `minimal` (default): rendered with the minimal shim.
- `full`: rendered with the full DOM (linkedom). A document with any full-tier component runs every component on the full tier.

With `@wc-toolkit/cem-ssr-metadata`, add `@ssr client-only`, `@ssr full`, or `@ssr minimal` to a class JSDoc to override the detected tier.

Other fields:

- `dependencies`: nested custom elements that are rendered inside this component's shadow root.
- `needsLightDomChildren`: the light DOM children are passed to the component as `this.innerHTML`.
- `needsAncestorStack`: the component sees a real DOM ancestor chain (`closest`, `parentElement`).
- `staticStyles`: CSS emitted inside the shadow template (minimal tier only).

Dependency nesting depth is limited to 15.

## Limits

- Listeners never fire. Microtasks run, but timers, `fetch`, and network work can't complete during a render. Fetch the data first and pass it in `state`. See [docs/engine.md](../../docs/engine.md#server-lifecycle-and-async-work) for the full table.
- `setTimeout` and `setInterval` accept calls but never fire, on both tiers.
- `@consume` context is not supported.
- Some framework behavior differs from browsers. See [full-tier differences](../../docs/engine.md#full-tier-linkedom-gaps-and-workarounds).
- `Intl` is limited to `NumberFormat`. Date and time formatting is not available yet.
- A render stops at the [time and memory limits](#resource-limits), which are on by default.

See the repository [README](../../README.md) for the full engine description and the [benchmarks](../../BENCHMARKS.md).
