# @wc-toolkit/ssr

Server-side rendering for Web Components. It renders each declared custom element to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the page shows the component's markup before any JavaScript runs.

The renderer is framework-agnostic. It runs your component bundle in a sandboxed JavaScript engine compiled to WebAssembly, and it reads a [Custom Elements Manifest](https://github.com/webcomponents/custom-elements-manifest) to decide how each component is rendered. It works with Lit, FAST, Stencil, LWC, and plain custom elements. The package has no runtime dependencies and runs on Node, Bun, Deno, and edge runtimes such as Cloudflare Workers.

## Install

```sh
npm install @wc-toolkit/ssr
```

You also need your components, bundled as one IIFE script that calls `customElements.define`. Any bundler works (esbuild, Rollup, Vite).

An SSR manifest (`ssr-manifest.json`) is optional. It is a JSON object from tag name to that element's metadata. Without one, every element the components define renders as `minimal`. A manifest adds `x-ssr` metadata: full-tier rendering, nested dependencies, light DOM and ancestor access. It also limits rendering to the elements it lists. Generate it with [`@wc-toolkit/cem-ssr-metadata`](../cem-ssr-metadata/README.md), or write it by hand. A Custom Elements Manifest carries no SSR metadata, so it can't be passed here.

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

`render(html, { state })` overrides the default state for one render.

### Options

| Option       | Type                                                          | Notes                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components` | `string`                                                      | The bundled component JavaScript. Required unless `artifact` is given.                                                                                                                                             |
| `artifact`   | `Uint8Array`                                                  | A bundle from `compileComponents`. Skips compiling the source on the first render. See [Precompiled components](#precompiled-components).                                                                          |
| `manifest`   | `object` or `string`                                          | Optional. Without it, every element the components define renders as `minimal`. With it, only the elements it lists are rendered.                                                                                   |
| `state`      | `Record<string, unknown>`                                     | Props keyed by tag name. Applied to every instance of that element.                                                                                                                                                 |
| `wasm`       | `WebAssembly.Module`, `BufferSource`, or a promise for either | Optional in Node, where the bundled module is loaded for you (`dist/node.js`). Required on edge runtimes, which cannot read files. Pass a `WebAssembly.Module` on those runtimes if they cannot compile from bytes. |

Errors from the renderer are thrown as `SsrError`. The manifest is parsed once, when `createSsr` is called, so a manifest that doesn't parse makes `createSsr` throw. Later changes to the manifest object have no effect; call `createSsr` again to use a new one.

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

## Wasm path

Node loads `ssr_wasm.wasm` from the package automatically. On edge runtimes, pass the module yourself, and resolve it through the bundler (wrangler's `CompiledWasm` rule, for example), not a relative path. Bundlers that move the server code can break a relative path.

Import component sources as text (`?raw` in Vite, or your bundler's text loader). Reading them from disk at runtime has the same relative-path problem.

## Component bundles

Bundle the components you render for the server, not for the browser alone. Lit reads a flag, `isServer`, which is `false` in browser builds. Components from libraries such as Web Awesome guard browser-only code with `if (isServer) return;`. In a browser build that guard does not protect them, so their browser-only calls (such as `ResizeObserver`) fail during the render. Build the server bundle with the Lit `isServer` export aliased to `true`:

```js
// esbuild plugin for the server bundle
const isServerFlag = {
  name: "server-flag",
  setup(build) {
    build.onResolve({ filter: /lit-html\/is-server\.js$/ }, () => ({ path: "server-flag", namespace: "server-flag" }));
    build.onLoad({ filter: /.*/, namespace: "server-flag" }, () => ({
      contents: "export const isServer = true;",
      loader: "js",
    }));
  },
};
```

This changes only the flag, not Lit's rendering. The static analyzer recognizes these guards, so the components keep their `full` or `minimal` tier.

## Framework middleware

Import from `@wc-toolkit/ssr/middleware`:

- `astroMiddleware(ssr)`: `export const onRequest = astroMiddleware(ssr)`. Works with `output: "server"` and `output: "static"`, since Astro runs it during the static build too.
- `sveltekitHandle(ssr)`: `export const handle = sveltekitHandle(ssr)` in `hooks.server.ts`.
- `createRequestHandler(ssr, handler)`: wraps any `(Request) => Response` handler, including Next.js route handlers.
- `tanstackStartMiddleware(ssr)`: the `.server` function of a TanStack Start request middleware (`createMiddleware().server(tanstackStartMiddleware(ssr))`).
- `solidStartMiddleware(ssr)`: an entry in SolidStart's `createMiddleware([...])`.
- `nitroRenderHook(ssr)`: `nitroApp.hooks.hook("render:response", nitroRenderHook(ssr))` for Nuxt and other Nitro apps.
- `eleventyTransform(ssr)`: `eleventyConfig.addTransform("ssr", eleventyTransform(ssr))`. Renders `.html` outputs only.
- `renderResponse(ssr, response)`: the building block for the above. Analog and React Router use it, or `createRequestHandler`, directly.

Next.js middleware cannot rewrite the body of a page that Next renders itself. Use `createRequestHandler` in route handlers, or render the page in your own handler.

```js
// src/middleware.js (Astro)
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/ssr";
import { astroMiddleware } from "@wc-toolkit/ssr/middleware";
import components from "./components/counter.js?raw";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/ssr/wasm"));
const ssr = await createSsr({ wasm, components, manifest });
export const onRequest = astroMiddleware(ssr);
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

## Hydration

The server markup is correct, but what the client bundle does with it is a page decision:

- **Keep** (default, no extra code). The server markup stays. FAST and LWC components keep it. Components that re-render on connect replace it, and Lit and Stencil append a second copy.
- **Replace**. Include `clearServerShadowRootsScript`, exported from this package, before the client bundles. It empties each declarative shadow root so each component renders once. The server content shows until the bundles run, so the props in `state` must match what the client renders.

Recommendation: keep for FAST and LWC, replace for Lit and Stencil, and either for vanilla components, depending on whether they re-render on connect. Lit and Stencil also have their own hydration builds, which this engine does not emit markers for.

Load the component bundle after the markup, at the end of `<body>`. If it runs first, each component attaches its shadow root before the parser reaches the server's `<template shadowrootmode>`, and the browser discards the server's copy. Components that create their shadow root in `connectedCallback` should reuse an existing one: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`.

## Framework status

| Framework | Status                       | Notes                                                                     |
| --------- | ---------------------------- | ------------------------------------------------------------------------- |
| Vanilla   | Works, minimal and full tier |                                                                           |
| Lit       | Works, full tier             | Client bundle duplicates the server render unless you use replace mode.   |
| FAST      | Works, full tier             | Hydrates in keep mode once the component sets `start` in its constructor. |
| Stencil   | Works, full tier             | Build with Stencil's `dist-custom-elements` target.                       |
| LWC       | Works, full tier             | Build with `@lwc/rollup-plugin` with synthetic shadow disabled.           |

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

- Listeners never fire. Microtasks run, but timers, `fetch`, and network work can't complete during a render. Fetch the data first and pass it in `state`. See [docs/engine.md](../../docs/engine.md#server-lifecycle-and-async-work) for the full table.
- `setTimeout` and `setInterval` accept calls but never fire, on both tiers.
- `@consume` context is not supported.
- Some framework behavior differs from browsers. The repository [README](../../README.md) lists the full-tier differences.
- `Intl` is limited to `NumberFormat`. Date and time formatting is not available yet.
- A render stops at the [time and memory limits](#resource-limits), which are on by default.

See the repository [README](../../README.md) for the full engine description and the [benchmarks](../../BENCHMARKS.md).
