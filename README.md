# ssr

Server-side rendering for Web Components. ssr renders each custom element on your page to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the markup is visible before any JavaScript runs.

It works with Vanilla, Lit, FAST, Stencil, and LWC components. The renderer is a QuickJS engine compiled to WebAssembly, so it runs on Node, Bun, Deno, and Cloudflare Workers.

## Get started

You need your components bundled as one script. An SSR manifest is optional, and you need one only for full-tier components or to opt elements out.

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

Run `cem analyze` (from [`@custom-elements-manifest/analyzer`](https://github.com/open-wc/custom-elements-manifest)). This writes `custom-elements.json`, with no SSR metadata, and `./ssr-manifest.json` with `x-ssr` metadata for each element. Set the plugin's `output` option to write the SSR manifest somewhere else, or pass `false` to write none.

To use [cem-generator](https://cem-generator.wc-toolkit.com/) instead, pass the plugin from the generator entry:

```js
import { generateCem } from "@wc-toolkit/cem-generator";
import { ssrMetadataPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

const manifest = generateCem({
  tsConfigPath: "tsconfig.json",
  plugins: [ssrMetadataPlugin()],
});
```

The generator entry needs a cem-generator that runs on TypeScript 7. The examples use both. The generator's config is [`cem-generator.config.mjs`](cem-generator.config.mjs). `pnpm build:manifest` writes `examples/manifest/custom-elements.json` and `examples/manifest/custom-elements.generator.json` (the Custom Elements Manifests), and `examples/manifest/analyzer-ssr-manifest.json` and `examples/manifest/ssr-manifest.json` (the SSR manifests) from the same components. The plugin's [README](packages/cem-ssr-metadata/README.md) covers the rules.

### 2. Bundle the components

Bundle the components you render into one IIFE that calls `customElements.define`. If the components come from an npm package, bundle an entry file that imports the package:

```sh
npx esbuild src/components/index.js --bundle --format=iife --outfile=dist/components.js
```

```js
// wc/components.js
import "@acme/ui";
```

```sh
npx esbuild wc/components.js --bundle --format=iife --outfile=dist/components.js
```

### 3. Render a page

```sh
npm install @wc-toolkit/ssr
```

```js
import { createSsr } from "@wc-toolkit/ssr";

const ssr = await createSsr({
  components: componentBundleJs, // dist/components.js, as a string
  manifest: manifestJson, // optional: ssr-manifest.json, as an object or string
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

The components in these sections come from an npm package. Install the package, plus its framework runtime if it has one, then bundle an entry file that imports it. esbuild resolves the package from `node_modules`, so the bundle contains the package's code. The same bundle serves the renderer and the browser.

The framework sections use a placeholder package, `@acme/ui`, which defines `acme-counter` and `acme-card`. Substitute your package name and tags. The runnable examples in `examples/` import the in-repo `@wc-toolkit/ssr-example-ui` package, which defines the same two tags.

If the package ships an SSR manifest, import it directly. The package must export it in its `exports` map (`"./ssr-manifest.json": "./ssr-manifest.json"`). Without a manifest, every element renders as `minimal`. A package that ships only a Custom Elements Manifest can write its SSR manifest with `cem-ssr-metadata`, or by hand.

The framework helpers live under `@wc-toolkit/ssr/middleware`. Where a page doesn't use a helper, call `ssr.render(html, { state })` directly.

In Node, `createSsr` loads the wasm for you. Servers that bundle their code (Astro, SvelteKit, Next.js, and Nitro-based apps such as Nuxt, SolidStart, and TanStack Start) can't find it next to the bundle, so the examples pass `wasm` explicitly. Edge runtimes always need it passed in. See [Nitro and bundled servers](#nitro-and-bundled-servers).

### Astro

```sh
npm install @wc-toolkit/ssr @acme/ui
npm install -D esbuild
```

The entry file imports the package:

```js
// wc/components.js
import "@acme/ui";
```

Bundle it into `public/`, so Astro serves the same file to the browser:

```json
{
  "scripts": {
    "build:components": "esbuild wc/components.js --bundle --format=iife --target=es2020 --outfile=public/components.js",
    "dev": "npm run build:components && astro dev",
    "build": "npm run build:components && astro build"
  }
}
```

The middleware reads that bundle as text and the manifest from the package:

```js
// src/middleware.js
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/ssr";
import { astroMiddleware } from "@wc-toolkit/ssr/middleware";
import components from "../public/components.js?raw";
import manifest from "@acme/ui/ssr-manifest.json";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/ssr/wasm"));

const ssr = await createSsr({ wasm, components, manifest });

export const onRequest = astroMiddleware(ssr);
```

The page uses the tags and loads the bundle for the browser:

```astro
---
// src/pages/index.astro
const title = "Hello from Astro";
---
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>{title}</title>
  </head>
  <body>
    <h1>{title}</h1>
    <acme-counter start="3"></acme-counter>
    <script src="/components.js"></script>
  </body>
</html>
```

Static output (`output: "static"`) also works. Astro runs the middleware during `astro build`, so the prerendered HTML already contains the declarative shadow roots. [`examples/astro-app`](examples/astro-app/README.md) builds both ways: `astro.config.mjs` is the server build, and `astro.static.config.mjs` is the static one.

### SvelteKit

The runnable app is [`examples/sveltekit`](examples/sveltekit/README.md). It uses `@sveltejs/adapter-node` and the Vite build.

```sh
npm install @wc-toolkit/ssr @acme/ui @sveltejs/kit @sveltejs/adapter-node svelte
npm install -D esbuild vite
```

```js
// wc/components.js
import "@acme/ui";
```

```json
{
  "scripts": {
    "build:components": "esbuild wc/components.js --bundle --format=iife --target=es2020 --outfile=static/components.js",
    "build": "pnpm build:components && vite build",
    "start": "node build"
  }
}
```

SvelteKit serves `static/` at the site root, so the bundle is available to the browser at `/components.js`. The hook renders each HTML response:

```ts
// src/hooks.server.ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Handle } from "@sveltejs/kit";
import { createSsr } from "@wc-toolkit/ssr";
import { sveltekitHandle } from "@wc-toolkit/ssr/middleware";
import manifest from "@acme/ui/ssr-manifest.json";

const wcHandle = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "static/components.js"), "utf8");
  return sveltekitHandle(await createSsr({ wasm, components, manifest }));
})();

export const handle: Handle = async (input) => (await wcHandle)(input);
```

Load the bundle after the markup in `src/app.html`, and use the tags in a route:

```html
<!-- src/app.html, inside <body>, after %sveltekit.body% -->
<script src="/components.js"></script>
```

```svelte
<!-- src/routes/+page.svelte -->
<h1>Home from SvelteKit</h1>
<acme-counter start="3"></acme-counter>
```

`sveltekitHandle` rewrites only `text/html` responses, and it renders with the default `state` passed to `createSsr`. For per-request props, render the page in a route with `ssr.render(html, { state })` instead.

### Next.js

The runnable app is [`examples/nextjs`](examples/nextjs/README.md). The page is a root route handler, `app/route.ts`, because `createRequestHandler` can only rewrite HTML that a handler returns.

```sh
npm install @wc-toolkit/ssr @acme/ui next react react-dom
npm install -D esbuild
```

```js
// wc/components.js
import "@acme/ui";
```

```json
{
  "scripts": {
    "build:components": "esbuild wc/components.js --bundle --format=iife --target=es2020 --outfile=public/components.js",
    "build": "pnpm build:components && next build",
    "start": "next start"
  }
}
```

The renderer is created in `lib/ssr.ts`. Next.js bundles its server code, so the wasm and the bundle are read from the project directory:

```ts
// lib/ssr.ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSsr } from "@wc-toolkit/ssr";
import manifest from "@acme/ui/ssr-manifest.json";

export const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "public/components.js"), "utf8");
  return createSsr({ wasm, components, manifest });
})();
```

The route handler returns the page, and `createRequestHandler` rewrites it:

```ts
// app/route.ts
import { createRequestHandler } from "@wc-toolkit/ssr/middleware";
import { ssrPromise } from "@/lib/ssr";

const page = () =>
  new Response(
    `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Next.js with ssr</title></head>
  <body>
    <h1>Home from Next.js</h1>
    <acme-counter start="3"></acme-counter>
    <script src="/components.js"></script>
  </body>
</html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );

export async function GET(request: Request) {
  return createRequestHandler(await ssrPromise, page)(request);
}
```

Next.js middleware can't rewrite a page that Next renders itself, so serve the page from a route handler. The handler can be any `(Request) => Response` function, including one that proxies an upstream page.

### Cloudflare Workers

```sh
npm install @wc-toolkit/ssr @acme/ui
npm install -D esbuild wrangler
```

```text
ssr-worker/
  wrangler.toml
  src/
    components-entry.js    # imports the package
    components.txt         # build output: IIFE bundle
    ssr_wasm.wasm       # build output: copied from the package
    index.js
```

Configure Wrangler to import the wasm and the bundle as modules:

```toml
# wrangler.toml
name = "ssr-worker"
main = "src/index.js"
compatibility_date = "2026-01-01"

[[rules]]
type = "CompiledWasm"
globs = ["**/*.wasm"]
fallthrough = false

[[rules]]
type = "Text"
globs = ["**/*.txt"]
fallthrough = false
```

```js
// src/components-entry.js
import "@acme/ui";
```

Build the bundle and copy the wasm:

```sh
npx esbuild src/components-entry.js --bundle --format=iife --target=es2020 --outfile=src/components.txt
cp node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm src/
```

Workers can't compile WebAssembly from bytes, so pass the module the bundler provides. Create the renderer once, as a promise, and reuse it across requests:

```js
// src/index.js
import { createSsr } from "@wc-toolkit/ssr";
import wasmModule from "./ssr_wasm.wasm";
import components from "./components.txt";
import manifest from "@acme/ui/ssr-manifest.json";

const ssrPromise = createSsr({ wasm: wasmModule, manifest, components });

export default {
  async fetch(request) {
    if (new URL(request.url).pathname !== "/") {
      return new Response("not found", { status: 404 });
    }

    const page = `<!doctype html>
<html><body>
  <h1>Edge</h1>
  <acme-counter start="5"></acme-counter>
  <acme-card></acme-card>
</body></html>`;

    const ssr = await ssrPromise;
    const html = ssr.render(page, { state: { "acme-card": { items: ["x", "y"] } } });
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  },
};
```

### Plain Node server (Vanilla)

No middleware is needed. Render the page with `ssr.render`, and serve the same bundle to the browser:

```sh
npm install @wc-toolkit/ssr @acme/ui
npm install -D esbuild
```

```js
// wc/components.js
import "@acme/ui";
```

```sh
npx esbuild wc/components.js --bundle --format=iife --target=es2020 --outfile=dist/components.js
```

```js
// server.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
import manifest from "@acme/ui/ssr-manifest.json" with { type: "json" };

const components = await readFile("dist/components.js", "utf8");
const ssr = await createSsr({ components, manifest });

const page = `<!doctype html>
<html>
  <head><title>Cards</title></head>
  <body>
    <acme-card></acme-card>
    <acme-counter start="3"></acme-counter>
    <script src="/components.js"></script>
  </body>
</html>`;

createServer((req, res) => {
  if (req.url === "/components.js") {
    res.setHeader("content-type", "text/javascript");
    res.end(components);
    return;
  }

  res.setHeader("content-type", "text/html; charset=utf-8");
  res.end(ssr.render(page, { state: { "acme-card": { items: ["a", "b"] } } }));
}).listen(3000);
```

The browser runs the same script, so the components keep their server markup in keep mode, the default.

### TanStack Start

The runnable app is [`examples/tanstack-start`](examples/tanstack-start/README.md). It uses the Nitro deployment preset.

```sh
npm install @wc-toolkit/ssr @acme/ui @tanstack/react-start @tanstack/react-router nitro
npm install -D esbuild vite
```

```js
// wc/components.js
import "@acme/ui";
```

The renderer lives in `lib/ssr.ts`. Nitro rejects top-level `await`, so it's created inside an async function, and the wasm is read from the installed package (see [Nitro and bundled servers](#nitro-and-bundled-servers)):

```ts
// lib/ssr.ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSsr } from "@wc-toolkit/ssr";
import manifest from "@acme/ui/ssr-manifest.json";

export const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "public/components.js"), "utf8");
  return createSsr({ wasm, components, manifest });
})();
```

A global request middleware in `src/start.ts` rewrites the response from every request:

```ts
// src/start.ts
import { createMiddleware, createStart } from "@tanstack/react-start";
import { tanstackStartMiddleware } from "@wc-toolkit/ssr/middleware";
import { ssrPromise } from "../lib/ssr";

const wcSsr = createMiddleware().server(async (options) => {
  const rewrite = tanstackStartMiddleware(await ssrPromise);
  return rewrite(options);
});

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [wcSsr],
  };
});
```

Load the bundle at the end of `<body>`, after the markup (see [Hydration](#hydration)), and use the tags in a route:

```tsx
// src/routes/__root.tsx, inside RootDocument
<body>
  {children}
  <script src="/components.js"></script>
  <Scripts />
</body>
```

```tsx
// src/routes/index.tsx
export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main>
      <h1>Home from TanStack Start</h1>
      <acme-counter start="3"></acme-counter>
    </main>
  );
}
```

Declare the custom element names for TSX (`src/custom-elements.d.ts`), and build with `pnpm build:components && vite build`.

### Analog (Angular)

The runnable app is [`examples/analog`](examples/analog/README.md). Analog's default server runs on Nitro, and the Nitro hooks I checked don't document a way to rewrite the response body, so this example uses a custom server entry. The entry is a Fetchable module (`default export { fetch }`).

```sh
npm install @wc-toolkit/ssr @acme/ui @analogjs/router @analogjs/platform @analogjs/vite-plugin-angular h3 srvx
npm install -D esbuild vite
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import analog from "@analogjs/platform";
import angular from "@analogjs/vite-plugin-angular";

export default defineConfig({
  plugins: [analog({ server: { entry: "src/server/main.ts" } }), angular()],
});
```

```ts
// src/server/main.ts
import { createAnalogRequestHandler } from "@analogjs/router/server";
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { components, ssrPromise } from "../../lib/ssr";

const handleAnalogRequest = createAnalogRequestHandler();

export default {
  async fetch(request: Request) {
    if (new URL(request.url).pathname === "/components.js") {
      return new Response(await components, { headers: { "content-type": "text/javascript" } });
    }

    const response = (await handleAnalogRequest(request)) ?? new Response("Not Found", { status: 404 });
    return renderResponse(await ssrPromise, response);
  },
};
```

`lib/ssr.ts` exports `components` (the bundle, read as text) and `ssrPromise` (the renderer), using the same pattern as the TanStack Start example. The Analog example runs the built entry with `srvx`. The entry doesn't serve `dist/client`, so `serve.mjs` does, before it hands the request to Analog:

```js
// serve.mjs
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "srvx";

const clientDir = fileURLToPath(new URL("./dist/client", import.meta.url));
const types = { ".js": "text/javascript", ".css": "text/css", ".ico": "image/x-icon", ".svg": "image/svg+xml" };
const { default: app } = await import("./dist/server/main.js");

serve({
  port: Number(process.env.PORT ?? 3000),
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/") {
      const file = join(clientDir, pathname);
      try {
        const body = await readFile(file);
        return new Response(body, { headers: { "content-type": types[extname(file)] ?? "application/octet-stream" } });
      } catch {
        // Not a client file: let Analog render the route.
      }
    }
    return app.fetch(request);
  },
});
```

The Angular page sets `CUSTOM_ELEMENTS_SCHEMA`, so Angular accepts the tags:

```ts
// src/app/pages/index.page.ts
import { Component, CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";

@Component({
  selector: "app-home",
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <h1>Home from Analog</h1>
    <acme-counter start="3"></acme-counter>
  `,
})
export default class Home {}
```

Add `<script src="/components.js"></script>` to `index.html`. A custom server can't prerender, and streaming SSR doesn't apply, because `renderResponse` reads the whole body.

### SolidStart

The runnable app is [`examples/solid-start`](examples/solid-start/README.md). It uses SolidStart v2, which runs on Nitro.

```sh
npm install @solidjs/start nitro solid-js @wc-toolkit/ssr @acme/ui
npm install -D esbuild vite
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { nitro } from "nitro/vite";
import { solidStart } from "@solidjs/start/config";

export default defineConfig({
  plugins: [solidStart({ middleware: "./src/middleware/index.ts" }), nitro()],
});
```

`lib/ssr.ts` is the same file as in the TanStack Start example. The middleware in `src/middleware/index.ts` passes the request through `solidStartMiddleware`:

```ts
// src/middleware/index.ts
import { createMiddleware } from "@solidjs/start/middleware";
import { solidStartMiddleware } from "@wc-toolkit/ssr/middleware";
import { ssrPromise } from "../../lib/ssr";

export default createMiddleware([
  async (event, next) => {
    const wcSsr = solidStartMiddleware(await ssrPromise);
    return wcSsr(event, next);
  },
]);
```

Load the bundle in the browser from `src/entry-server.tsx`, inside the document body:

```tsx
<script src="/components.js"></script>
```

SolidStart's `next()` resolves to `{ body }`, not a `Response`, with the status and headers on `event.res`. That's why `solidStartMiddleware` reads the body itself rather than calling `renderResponse`.

### React Router (v8 framework mode)

The runnable app is [`examples/react-router`](examples/react-router/README.md). It's a React Router v8 framework-mode app.

```ts
// app/lib/ssr.server.ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSsr } from "@wc-toolkit/ssr";
import manifest from "@acme/ui/ssr-manifest.json";

export const ssr = await createSsr({
  wasm: await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm")),
  components: await readFile(join(process.cwd(), "public/components.js"), "utf8"),
  manifest,
});
```

Reveal the default `entry.server.tsx` with `npx react-router reveal entry.server`, keep its document renderer as `renderDocument`, and wrap it in the default export. The v8 default also takes a `loadContext` argument, which the wrapper doesn't need:

```tsx
// app/entry.server.tsx
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { ssr } from "./lib/ssr.server";

// renderDocument is the revealed default implementation, unchanged.

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
) {
  const response = await renderDocument(request, responseStatusCode, responseHeaders, routerContext);
  return renderResponse(ssr, response);
}
```

Load the bundle from the body of `Layout` in `app/root.tsx`:

```tsx
<body>
  {children}
  <script src="/components.js"></script>
  <ScrollRestoration />
  <Scripts />
</body>
```

`renderResponse` reads the whole stream before it rewrites the HTML, so the response is buffered rather than streamed.

### Nuxt

The runnable app is [`examples/nuxt`](examples/nuxt/README.md).

```sh
npm install @wc-toolkit/ssr @acme/ui nuxt vue
npm install -D esbuild
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  app: {
    head: {
      script: [{ src: "/components.js", tagPosition: "bodyClose" }],
    },
  },
  vue: {
    compilerOptions: {
      isCustomElement: (tag) => tag.startsWith("acme-"),
    },
  },
});
```

The server plugin registers `nitroRenderHook` on Nitro's `render:response` hook. Like the other Nitro examples, it creates the renderer in an async function and reads the wasm from the installed package:

```ts
// server/plugins/ssr.ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSsr } from "@wc-toolkit/ssr";
import { nitroRenderHook } from "@wc-toolkit/ssr/middleware";
import manifest from "@acme/ui/ssr-manifest.json";

const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "public/components.js"), "utf8");
  return createSsr({ wasm, components, manifest });
})();

export default defineNitroPlugin(async (nitroApp) => {
  nitroApp.hooks.hook("render:response", nitroRenderHook(await ssrPromise));
});
```

Pages use the tags directly. Start the server from the project root, because the plugin reads the bundle and the wasm from `process.cwd()`.

### 11ty (Eleventy)

The runnable site is [`examples/eleventy`](examples/eleventy/README.md). Eleventy has no runtime server, so ssr runs as a build-time transform.

```sh
npm install @wc-toolkit/ssr @acme/ui
npm install -D @11ty/eleventy esbuild
```

```js
// eleventy.config.mjs
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
import { eleventyTransform } from "@wc-toolkit/ssr/middleware";
import manifest from "@acme/ui/ssr-manifest.json" with { type: "json" };

export default async function (eleventyConfig) {
  const components = await readFile("public/components.js", "utf8");
  const ssr = await createSsr({ components, manifest });

  eleventyConfig.ignores.add("README.md");
  eleventyConfig.addPassthroughCopy({ "public/components.js": "components.js" });
  eleventyConfig.addTransform("ssr", eleventyTransform(ssr));
}
```

```njk
---
title: Home
---
<h1>{{ title }}</h1>
<acme-counter start="3"></acme-counter>
<script src="/components.js"></script>
```

Build with `esbuild` (for `public/components.js`), then `eleventy`. Each page is rendered with the default `state` from `createSsr`, because transforms receive only the HTML.

### AWS Lambda

The runnable handler is [`examples/aws-lambda`](examples/aws-lambda/README.md). It uses the Node.js runtime, so the renderer loads its wasm from the package and no bundler is needed.

```js
// src/index.mjs
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";

const ssrPromise = readFile(new URL("../dist/components.js", import.meta.url), "utf8").then((components) =>
  createSsr({ components, manifest }),
);

export async function handler(event) {
  const ssr = await ssrPromise;
  const html = ssr.render(pageHtml);
  return { statusCode: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: html };
}
```

Create the renderer once, outside the handler, so warm invocations reuse it. Ship `node_modules/@wc-toolkit/ssr` in the deployment package, because the wasm file lives there. To cut cold-start time, build an artifact with `buildArtifact` (see [Precompiled components](packages/ssr/README.md#precompiled-components)) and pass `artifact` instead of `components`.

### Static hosting on AWS (S3 and CloudFront)

Static output needs no runtime. Render at build time, then upload the files:

- Astro: `astro build --config astro.static.config.mjs` (see [`examples/astro-app`](examples/astro-app/README.md)). Eleventy and other static generators work the same way, through their build-time transform.
- Upload `dist/` to an S3 bucket and serve it through a CloudFront distribution with the bucket as origin, using origin access control so the bucket stays private.

Only the build-time render is tested in this repository. The upload and CloudFront setup are not run here.

### Nitro and bundled servers

Two constraints came up in these examples:

- **No top-level `await` in Nitro server code.** Nitro compiles to an ES2019 target. Create the renderer in an async function (`const ssrPromise = (async () => { ... })()`) and await it inside a plugin or a middleware.
- **Read the wasm from the package.** A bundled server can't find `ssr_wasm.wasm` next to the bundled `@wc-toolkit/ssr` code. Read it from `node_modules/@wc-toolkit/ssr/dist/` and pass `wasm` to `createSsr`. `createSsr` uses the bundled wasm only when `wasm` is omitted.

### Bundler notes

Two details matter once a bundler handles your server code:

- Resolve the wasm through `@wc-toolkit/ssr/wasm`, not a relative path. A relative path points into `dist/` after bundling.
- Import component sources as text (`?raw` in Vite, or your bundler's text loader). Reading them from disk at runtime has the same problem.

## Component libraries

Lit, FAST, Stencil, and LWC use the same ssr calls as the examples above: bundle the components into one IIFE, pass the bundle and the manifest to `createSsr`, and render. Each library differs only in its build, its manifest, and its hydration mode:

| Library | Build change                                              | Manifest                                | Hydration |
| ------- | --------------------------------------------------------- | --------------------------------------- | --------- |
| Lit     | Server bundle with `isServer` set to `true`               | `cem analyze` (recognizes `LitElement`) | Replace   |
| FAST    | None                                                      | Hand-written `x-ssr` entries            | Keep      |
| Stencil | `dist-custom-elements` target                             | `cem analyze` (recognizes `@Component`) | Replace   |
| LWC     | Rollup with `disableSyntheticShadowSupport`               | Hand-written `x-ssr` entries            | Keep      |

### Other component frameworks

Preact, Svelte, Solid, and Vue components also render, as custom elements built from their own tooling. Each one needs `domComplexity: "full"` in its manifest entry, because the minimal tier doesn't provide the DOM APIs their runtimes use. On the minimal tier, Preact and Solid fail with an error, and Vue renders an empty shadow root with no error. Svelte fails on the minimal tier too.

The fixtures are in [`examples/elements`](examples/elements). Each one bundles its component into an IIFE, which the same `createSsr` call renders:

- Preact: `preact-custom-element` wraps a function component with `shadow: true`.
- Svelte: `<svelte:options customElement="svelte-counter" />`, compiled with `customElement: true`.
- Solid: `solid-element`'s `customElement`, compiled with `babel-preset-solid`.
- Vue: `defineCustomElement` with a render function.

Angular Elements connects without errors but renders nothing on the server yet, so it isn't supported. See the [framework status](#framework-status) table for the current list.

### Lit

Lit components re-render on connect and append a second copy of the markup, so this example uses replace mode and two builds of the same entry. Install the package and `lit`, which it lists as a peer dependency:

```sh
npm install @wc-toolkit/ssr @acme/lit-ui lit
npm install -D esbuild
```

```js
// wc/components.js
import "@acme/lit-ui";
```

The server build sets Lit's `isServer` flag to `true`. Without it, browser-only code in Lit or in libraries that guard with `isServer` can fail during the render. The client build is a normal build:

```js
// wc/build.mjs
import { build } from "esbuild";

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

await build({
  entryPoints: ["wc/components.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "public/client.js",
});

await build({
  entryPoints: ["wc/components.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "dist/server.js",
  plugins: [isServerFlag],
});
```

The server renders with the server bundle and the package's manifest. The clearing script runs before the client bundle, so Lit renders into empty shadow roots instead of appending after the server markup:

```js
// server.mjs
import { readFile } from "node:fs/promises";
import { createSsr, clearServerShadowRootsScript } from "@wc-toolkit/ssr";
import manifest from "@acme/lit-ui/ssr-manifest.json" with { type: "json" };

const components = await readFile("dist/server.js", "utf8");
const ssr = await createSsr({ components, manifest });

export function renderPage() {
  return ssr.render(`<!doctype html>
<html>
  <body>
    <acme-counter start="3"></acme-counter>
    ${clearServerShadowRootsScript}
    <script src="/client.js"></script>
  </body>
</html>`);
}
```

The `start="3"` attribute in the server page must match what the client renders.

### FAST

FAST components register with `define({ name })`. `cem-ssr-metadata` reads that form when the define call is in the same file as the class. If the package's SSR manifest has no entries for its FAST elements, for example because the define call is in another file, write those entries yourself and combine them with the package's manifest.

```sh
npm install @wc-toolkit/ssr @acme/fast-ui @microsoft/fast-element
npm install -D esbuild
```

```js
// wc/components.js
import "@acme/fast-ui";
```

FAST hydrates in keep mode, so the page doesn't need the clearing script. One bundle serves both the server and the browser:

```sh
npx esbuild wc/components.js --bundle --format=iife --target=es2020 --outfile=dist/components.js
```

```js
// server.mjs
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
import packaged from "@acme/fast-ui/ssr-manifest.json" with { type: "json" };

const components = await readFile("dist/components.js", "utf8");

const manifest = {
  modules: [
    ...packaged.modules,
    {
      declarations: [
        {
          kind: "class",
          name: "AcmeFastCounter",
          tagName: "acme-fast-counter",
          customElement: true,
          "x-ssr": {
            framework: "fast",
            domComplexity: "full",
            dependencies: [],
            needsLightDomChildren: false,
            needsAncestorStack: false,
          },
        },
      ],
    },
  ],
};

const ssr = await createSsr({ components, manifest });

export const html = ssr.render(`<!doctype html>
<html>
  <body>
    <acme-fast-counter start="3"></acme-fast-counter>
    <script src="/components.js"></script>
  </body>
</html>`);
```

Set `start` in the constructor so the first render has a value. If the package already includes `x-ssr` for its FAST elements, drop the extra entry and use `packaged` directly.

### Stencil

Stencil libraries are published as built custom elements, so the consumer imports the package and calls the define function that the library exports. Check the library's docs for the name, which is `defineCustomElements` in many Stencil libraries:

```sh
npm install @wc-toolkit/ssr @acme/stencil-ui
npm install -D esbuild
```

```js
// wc/components.js
import { defineCustomElements } from "@acme/stencil-ui";

defineCustomElements();
```

```sh
npx esbuild wc/components.js --bundle --format=iife --target=es2020 --outfile=dist/components.js
```

The package's manifest carries `x-ssr` metadata for Stencil elements, because the analyzer recognizes the `@Component` decorator when the package is built. Stencil appends a second copy of the markup on connect, so the page uses replace mode:

```js
// server.mjs
import { readFile } from "node:fs/promises";
import { createSsr, clearServerShadowRootsScript } from "@wc-toolkit/ssr";
import manifest from "@acme/stencil-ui/ssr-manifest.json" with { type: "json" };

const components = await readFile("dist/components.js", "utf8");
const ssr = await createSsr({ components, manifest });

export const html = ssr.render(`<!doctype html>
<html>
  <body>
    <acme-stencil-counter start="3"></acme-stencil-counter>
    ${clearServerShadowRootsScript}
    <script src="/components.js"></script>
  </body>
</html>`);
```

### LWC

LWC libraries export component classes rather than registering the elements, so the entry registers them. Install the package and the `lwc` runtime, then bundle with rollup:

```sh
npm install @wc-toolkit/ssr @acme/lwc-ui lwc
npm install -D rollup @rollup/plugin-node-resolve @lwc/rollup-plugin
```

```js
// wc/entry.js
import { Counter } from "@acme/lwc-ui";

customElements.define("acme-counter", Counter.CustomElementConstructor);
```

```js
// wc/build.mjs
import { rollup } from "rollup";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import lwc from "@lwc/rollup-plugin";

const bundle = await rollup({
  input: "wc/entry.js",
  plugins: [nodeResolve(), lwc({ disableSyntheticShadowSupport: true })],
});

await bundle.write({ file: "dist/components.js", format: "iife", name: "acmeLwc" });
await bundle.close();
```

The package's manifest is used as-is when it has `x-ssr` metadata for its elements. If it doesn't, write the entry by hand, as with FAST. LWC keeps the server markup in keep mode, so the page needs no clearing script:

```js
// server.mjs
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
import manifest from "@acme/lwc-ui/ssr-manifest.json" with { type: "json" };

const components = await readFile("dist/components.js", "utf8");
const ssr = await createSsr({ components, manifest });

export const html = ssr.render(`<!doctype html>
<html>
  <body>
    <acme-counter start="3"></acme-counter>
    <script src="/components.js"></script>
  </body>
</html>`);
```

## Hydration

The server markup is correct. What the client bundle does with it is a page decision:

- **Keep** (default): the server markup stays. Use this for FAST and LWC. Components that re-render on connect replace it.
- **Replace**: include `clearServerShadowRootsScript`, exported from `@wc-toolkit/ssr`, before your client bundles. It empties each declarative shadow root so each component renders once. Use this for Lit and Stencil, which otherwise append a second copy. Props in `state` must match what the client renders.

Recommendation: keep for FAST and LWC, replace for Lit and Stencil, and either for Vanilla.

Whichever mode you pick, load the component bundle after the markup, at the end of `<body>`. If the bundle runs first, each component attaches its shadow root before the parser reaches the server's `<template shadowrootmode>`. The browser then discards the server's copy and logs "A second declarative shadow root cannot be created on a host." Components that create their shadow root in `connectedCallback` should also reuse an existing one: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`.

## Framework status

| Framework | Status                       | Notes                                                                                                                           |
| --------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Vanilla   | Works, minimal and full tier |                                                                                                                                 |
| Lit       | Works, full tier             | Bundle the server build with `isServer` set to `true`. See the [host README](packages/ssr/README.md#component-bundles). |
| FAST      | Works, full tier             | Set `start` in the constructor. Hydrates in keep mode.                                                                          |
| Stencil   | Works, full tier             | Build with Stencil's `dist-custom-elements` target.                                                                             |
| LWC       | Works, full tier             | Build with `@lwc/rollup-plugin`, synthetic shadow disabled.                                                                     |
| Preact    | Works, full tier (fixture)   | Set `domComplexity: "full"`. The minimal tier lacks `CustomEvent`. See `examples/elements`.                                 |
| Svelte    | Works, full tier (fixture)   | Compile with `customElement: true`, and set `domComplexity: "full"`. See `examples/elements`.                               |
| Solid     | Works, full tier (fixture)   | Built with `solid-element` and `babel-preset-solid`. Set `domComplexity: "full"`. See `examples/elements`.                  |
| Vue       | Works, full tier (fixture)   | Built with `defineCustomElement` and a render function. Set `domComplexity: "full"`. The minimal tier renders an empty shadow root with no error. See `examples/elements`. |
| Angular Elements | Not yet              | Connects without errors but renders nothing on the server. Tracked by a todo test in `tests/elements.test.mjs`.               |

FAST components register with `FastCounter.define({ name })`. `cem-ssr-metadata` reads that form when the define call is in the class's file, so the plugin writes their entries. Write them by hand only when the define call is in another file.

### Server frameworks

Each framework has a runnable example in `examples/`. `pnpm validate:examples` loads the nine apps in headless Chrome, and `pnpm test` starts the built servers and checks the HTML.

| Framework        | Example                                    | Hook or entry point                              | Checks                                |
| ---------------- | ------------------------------------------ | ------------------------------------------------ | ------------------------------------- |
| Astro            | [`astro-app`](examples/astro-app)          | `astroMiddleware`                                | Node test (server and static), browser |
| SvelteKit        | [`sveltekit`](examples/sveltekit)          | `sveltekitHandle` in `hooks.server.ts`           | Node test, browser                    |
| Next.js          | [`nextjs`](examples/nextjs)                | `createRequestHandler` in a route handler        | Node test, browser                    |
| Nuxt             | [`nuxt`](examples/nuxt)                    | `nitroRenderHook` on `render:response`           | Node test, browser                    |
| React Router v8  | [`react-router`](examples/react-router)    | `renderResponse` in `entry.server.tsx`           | Node test, browser                    |
| TanStack Start   | [`tanstack-start`](examples/tanstack-start) | `tanstackStartMiddleware` in `src/start.ts`     | Node test, browser                    |
| SolidStart v2    | [`solid-start`](examples/solid-start)      | `solidStartMiddleware` in the middleware file    | Node test, browser                    |
| Analog           | [`analog`](examples/analog)                | Custom server entry with `renderResponse`        | Node test, browser                    |
| 11ty (Eleventy)  | [`eleventy`](examples/eleventy)            | `eleventyTransform` (build time)                 | Node test on built output, browser    |
| Cloudflare Workers | [`worker`](examples/worker)              | `createSsr` with the wasm module                 | wrangler test (no client bundle)      |
| Vercel Edge Functions | [`vercel-edge`](examples/vercel-edge) | `createSsr` with the `?module` wasm import      | esbuild bundle test (not deployed)    |
| AWS Lambda       | [`aws-lambda`](examples/aws-lambda)        | `handler` on the Node.js runtime                 | Node handler test (not deployed)      |

The examples import the in-repo `@wc-toolkit/ssr-example-ui` package, which defines the same tags as the `@acme/ui` placeholder used in the framework sections above.

## Limits

- Event listeners and timers don't run on the server. `dispatchEvent` is a no-op.
- `@consume` context is not supported.
- Nesting depth is limited to 15.
- `Intl` only covers `NumberFormat`. Date and time formatting is not available yet.
- Tested runtimes: Node 24, Bun 1.3, Deno 2.9, and Cloudflare Workers (`workerd`). Vercel Edge is checked with a local esbuild bundle and handler run, not `vercel build` or a deployed function. The AWS Lambda handler is checked by calling it in Node, not by deploying to Lambda. Other edge hosts haven't been run.
- `style.sheet` on a `<style>` element is an empty sheet on the full tier. Its `cssRules` is always empty, so components that read parsed CSS rules on the server see none.
- Vercel Edge's gzipped code limit is 1 MB on Hobby and 2 MB on Pro. The renderer's wasm is about 0.78 MB gzipped with the size-focused release profile in `Cargo.toml` and the empty CSS stub, so it fits Hobby. The component bundle and handler add a few KB more.

## Packages

| Package                                                               | Purpose                                                  |
| --------------------------------------------------------------------- | -------------------------------------------------------- |
| [`@wc-toolkit/ssr`](packages/ssr/README.md)                | Render pages. Public API, middleware, and the wasm path. |
| [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md) | Writes the SSR manifest, with `x-ssr` metadata for each element. |

For the engine internals (tier rules, full-tier DOM workarounds, browser checks, performance), see [docs/engine.md](docs/engine.md). Benchmarks are in [BENCHMARKS.md](BENCHMARKS.md).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow. Each package has its own `CONTRIBUTING.md`.
