# Ship an SSR preset with a component library

A library can bundle its server components and manifest once, then expose an SSR entry for consumers. This hides renderer setup and gives apps a small surface such as `renderPage`, `head`, and `middleware`.

## Build the component source as a string module

The preset needs the component bundle as a string. Generate that module during the library build rather than reading a bundle file at server runtime; framework build tools may move or inline files.

The in-repo [`@wc-toolkit/ssr-example-ui`](../examples/ui-components/README.md) demonstrates this pattern. Its build script creates `dist/ssr-components.js`, a module that exports the IIFE bundle string.

## Create the preset

The library's Node entry can import the bundle string and SSR manifest, then call `createPreset`:

```js
// src/ssr.js
import { createPreset } from "@wc-toolkit/ssr";
import components from "../dist/ssr-components.js";
import manifest from "../ssr-manifest.json" with { type: "json" };

export const preset = createPreset({ components, manifest });
export const { getSsr, renderPage, head, middleware } = preset;
```

Expose the entry and manifest from the library's `package.json`:

```json
{
  "exports": {
    "./ssr": "./dist/ssr.js",
    "./ssr-manifest.json": "./ssr-manifest.json"
  }
}
```

Generate the manifest with [`@wc-toolkit/cem-ssr-metadata`](manifest.md). A Custom Elements Manifest does not contain the SSR-specific metadata the renderer needs.

## Preset API

- `renderPage(html, { state, wasm })` renders a page. State is per render, keyed by tag, and applies to every instance of that tag.
- `getSsr(wasm?)` returns the underlying renderer, created lazily and cached per wasm module.
- `head()` returns the hydration script selected by the preset's `hydration` option.
- `middleware.response(response, { wasm, state })` rewrites an HTML response and accepts per-response state.

`createPreset` accepts the same renderer options as `createSsr`, except `state`, which belongs to each render. It caches one renderer per wasm module; reuse the same module object to reuse its renderer.

Create the preset once when the module loads and reuse it. On Node, the package loads its bundled wasm automatically. Bundled servers may need an explicit wasm import; see [Framework guides](frameworks.md#nitro-and-bundled-servers).

`head()` returns the selected hydration script, or an empty string when none is needed. Put it before the client component bundle. Read the [hydration guide](hydration.md) for the modes and their tradeoffs.

Example consumer:

```js
import { middleware } from "@acme/ui/ssr";

export async function handleRequest(request) {
  const response = await renderApp(request);
  return middleware.response(response, {
    state: { "acme-card": { items: await loadItems(request) } },
  });
}
```

`middleware.response` buffers the complete HTML response, so use it only where buffering is acceptable. For streaming responses, use a non-streaming integration point or call `renderPage` on the completed HTML.

## Edge entry

Edge runtimes need the wasm module and component string supplied by the app's bundler. A library can expose a factory that accepts them:

```js
// src/ssr-edge.js
import { createPreset } from "@wc-toolkit/ssr";
import manifest from "../ssr-manifest.json" with { type: "json" };

export function createEdgePreset({ wasm, components }) {
  return createPreset({ wasm, components, manifest });
}
```

The app imports the generated component string and wasm module, creates the preset once, and reuses it. See the runnable [Worker example](../examples/worker/README.md) and [shared example library](../examples/ui-components/README.md).

## Connect the preset to a framework

The preset is framework-neutral. These examples use `getSsr()` with the framework helpers; `middleware.response()` is also available where the framework gives you a `Response`.

### Astro

```js
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "@acme/ui/ssr";

const ssr = await getSsr();
export const onRequest = async (context, next) => renderResponse(ssr, await next());
```

### SvelteKit

```ts
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "@acme/ui/ssr";

const ssrPromise = getSsr();
export const handle = async ({ event, resolve }) => renderResponse(await ssrPromise, await resolve(event));
```

### Nuxt (Nitro)

```ts
import { nitroRenderHook } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "@acme/ui/ssr";

export default defineNitroPlugin(async (nitroApp) => {
  nitroApp.hooks.hook("render:response", nitroRenderHook(await getSsr()));
});
```

### Next.js route handler

```js
import { middleware } from "@acme/ui/ssr";

export const GET = async (request) => middleware.response(await fetchPage(request));
```

Next.js middleware cannot rewrite the body of a page rendered by Next itself. Use a route handler that returns a `Response`.

### Eleventy

```js
import { eleventyTransform } from "@wc-toolkit/ssr/middleware";
import { getSsr } from "@acme/ui/ssr";

export default async function (eleventyConfig) {
  eleventyConfig.addTransform("ssr", eleventyTransform(await getSsr()));
}
```

All response-rewriting helpers buffer the HTML body. For framework details and edge examples, see the [framework guide](frameworks.md#server-frameworks).
