# wc-ssr

Server-side rendering for Web Components. wc-ssr renders each custom element on your page to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the markup is visible before any JavaScript runs.

It works with Vanilla, Lit, FAST, Stencil, and LWC components. The renderer is a QuickJS engine compiled to WebAssembly, so it runs on Node, Bun, Deno, and Cloudflare Workers.

## Get started

You need your components bundled as one script. A Custom Elements Manifest with SSR metadata is optional, and you need one only for full-tier components or to opt elements out.

### 1. Generate the manifest (optional)

Add the analyzer plugin to a Custom Elements Manifest config:

```js
// custom-elements-manifest.config.mjs
import ssrMetadata from "@wc-toolkit/cem-ssr-metadata";

export default {
  globs: ["src/components/**/*.{js,ts}"],
  outdir: ".",
  plugins: [ssrMetadata()],
};
```

Run `cem analyze` (from [`@custom-elements-manifest/analyzer`](https://github.com/open-wc/custom-elements-manifest)). This writes `custom-elements.json` with `x-ssr` metadata on each element.

To use [cem-generator](https://cem-generator.wc-toolkit.com/) instead, pass the plugin from the generator entry:

```js
import { generateCem } from "@wc-toolkit/cem-generator";
import { ssrMetadataPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

const manifest = generateCem({
  tsConfigPath: "tsconfig.json",
  plugins: [ssrMetadataPlugin()],
});
```

The generator entry needs a cem-generator that runs on TypeScript 7. The examples use both. The generator's config is [`cem-generator.config.mjs`](cem-generator.config.mjs), and `pnpm build:manifest` writes both `examples/manifest/custom-elements.json` (analyzer) and `examples/manifest/custom-elements.generator.json` (generator) from the same components. The plugin's [README](packages/cem-ssr-metadata/README.md) covers the rules.

### 2. Bundle the components

Bundle the components you render into one IIFE that calls `customElements.define`:

```sh
npx esbuild src/components/index.js --bundle --format=iife --outfile=dist/components.js
```

### 3. Render a page

```sh
npm install @wc-toolkit/wc-ssr
```

```js
import { createSsr } from "@wc-toolkit/wc-ssr";

const ssr = await createSsr({
  components: componentBundleJs, // dist/components.js, as a string
  manifest: manifestJson, // optional: custom-elements.json, as an object or string
  state: { "my-card": { items: ["a"] } }, // optional props, keyed by tag name
});

const html = ssr.render(pageHtml);
```

`render` returns the page with each declared element filled in. Pass `{ state }` to `render` to override the default state for one request.

| Option       | Type                                                          | Notes                                                                                                                             |
| ------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `components` | `string`                                                      | The bundled component JavaScript. Required.                                                                                       |
| `manifest`   | `object` or `string`                                          | Optional. Without it, every element the components define renders as `minimal`. With it, only the elements it lists are rendered. |
| `state`      | `Record<string, unknown>`                                     | Props keyed by tag name. Applied to every instance of that element.                                                               |
| `wasm`       | `WebAssembly.Module`, `BufferSource`, or a promise for either | Optional in Node, where the bundled module is loaded for you. Required on edge runtimes such as Cloudflare Workers.               |

Errors from the renderer are thrown as `SsrError`.

## Use it in a framework

Framework helpers live under `@wc-toolkit/wc-ssr/middleware`.

**Astro:** export the middleware from `src/middleware.js`:

```js
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/wc-ssr";
import { astroMiddleware } from "@wc-toolkit/wc-ssr/middleware";
import components from "./components/counter.js?raw";
import manifest from "./custom-elements.json";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/wc-ssr/wasm"));
const ssr = await createSsr({ wasm, components, manifest });
export const onRequest = astroMiddleware(ssr);
```

**SvelteKit:** `export const handle = sveltekitHandle(ssr)` in `hooks.server.ts`.

**Next.js, or any `(Request) => Response` handler:** wrap it with `createRequestHandler(ssr, handler)`. Next.js middleware cannot rewrite the body of a page Next renders itself, so render the page in a route handler.

**Cloudflare Workers:** Workers can't compile WebAssembly from bytes. Import the module from the bundler and await `createSsr` once:

```js
import { createSsr } from "@wc-toolkit/wc-ssr";
import wasmModule from "./wc_ssr_wasm.wasm"; // wrangler: [[rules]] type = "CompiledWasm"
import components from "./components.txt"; // wrangler: [[rules]] type = "Text"

const ssrPromise = createSsr({ wasm: wasmModule, manifest, components });
```

See [`examples/worker`](examples/worker/README.md) for the full setup.

Two details matter once a bundler handles your server code:

- Resolve the wasm through `@wc-toolkit/wc-ssr/wasm`, not a relative path. A relative path points into `dist/` after bundling.
- Import component sources as text (`?raw` in Vite, or your bundler's text loader). Reading them from disk at runtime has the same problem.

## Hydration

The server markup is correct. What the client bundle does with it is a page decision:

- **Keep** (default): the server markup stays. Use this for FAST and LWC. Components that re-render on connect replace it.
- **Replace**: include `clearServerShadowRootsScript`, exported from `@wc-toolkit/wc-ssr`, before your client bundles. It empties each declarative shadow root so each component renders once. Use this for Lit and Stencil, which otherwise append a second copy. Props in `state` must match what the client renders.

Recommendation: keep for FAST and LWC, replace for Lit and Stencil, and either for Vanilla.

## Framework status

| Framework | Status                       | Notes                                                                                                                           |
| --------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Vanilla   | Works, minimal and full tier |                                                                                                                                 |
| Lit       | Works, full tier             | Bundle the server build with `isServer` set to `true`. See the [host README](packages/wc-ssr-host/README.md#component-bundles). |
| FAST      | Works, full tier             | Set `start` in the constructor. Hydrates in keep mode.                                                                          |
| Stencil   | Works, full tier             | Build with Stencil's `dist-custom-elements` target.                                                                             |
| LWC       | Works, full tier             | Build with `@lwc/rollup-plugin`, synthetic shadow disabled.                                                                     |

FAST components register with `FastCounter.define({ name })`, which the analyzer doesn't recognize yet, so their manifest entries need hand-written `x-ssr`.

## Limits

- Event listeners and timers don't run on the server. `dispatchEvent` is a no-op.
- `@consume` context is not supported.
- Nesting depth is limited to 15.
- `Intl` only covers `NumberFormat`. Date and time formatting is not available yet.
- Tested runtimes: Node 24, Bun 1.3, Deno 2.9, and Cloudflare Workers (`workerd`). Other edge hosts haven't been run.

## Packages

| Package                                                               | Purpose                                                  |
| --------------------------------------------------------------------- | -------------------------------------------------------- |
| [`@wc-toolkit/wc-ssr`](packages/wc-ssr-host/README.md)                | Render pages. Public API, middleware, and the wasm path. |
| [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md) | Adds `x-ssr` metadata to a Custom Elements Manifest.     |

For the engine internals (tier rules, full-tier DOM workarounds, browser checks, performance), see [docs/engine.md](docs/engine.md). Benchmarks are in [BENCHMARKS.md](BENCHMARKS.md).

## Contributing

```sh
brew install wasi-libc   # QuickJS's C code needs a WASI sysroot
pnpm install
pnpm test                # builds the shims, examples, wasm and host, then runs tests
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow. Each package has its own `CONTRIBUTING.md`.
