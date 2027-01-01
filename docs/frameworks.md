# Framework guides

Recipes for running `@wc-toolkit/ssr` in each framework and component library. For an existing app, first check whether your component library provides an SSR preset; the [Quick start](../README.md#quick-start) is for trying a standalone server. See [Hydration](../README.md#hydration) for how the browser should treat the server markup.

Each framework has a runnable app in `examples/`. The [server frameworks](#server-frameworks) table lists them.

## Use it in a framework

First check whether your component package provides an SSR entry or preset (for example, `@acme/ui/ssr`). Prefer it: the library can bundle its components and manifest once and expose a small API such as `renderPage`, `head`, and `middleware`, leaving the app to connect one framework hook. See the [library preset guide](library-presets.md).

The recipes below show the lower-level setup for packages without a preset. In those examples, components come from an npm package. Install the package, plus its framework runtime if it has one, then bundle an entry file that imports it. Your bundler resolves the package from `node_modules`, so the bundle contains the package's code. The same bundle serves the renderer and the browser.

The framework sections use a placeholder package, `@acme/ui`, which defines `acme-counter` and `acme-card`. Substitute your package name and tags. The runnable examples in `examples/` import the in-repo `@wc-toolkit/ssr-example-ui` package, which defines the same two tags.

If the package ships an SSR manifest, import it directly. The package must export it in its `exports` map (`"./ssr-manifest.json": "./ssr-manifest.json"`). Without a manifest, every registered element renders on the full tier. A package that ships only a Custom Elements Manifest can write its SSR manifest with `cem-ssr-metadata`, or by hand; the manifest also limits rendering to its listed tags.

The framework helpers live under `@wc-toolkit/ssr/middleware`. `renderResponse(ssr, response, { state })` accepts per-request state, keyed by tag and applied to every instance of that tag. It buffers the entire HTML response body, so use it only on a non-streaming response. Where a page doesn't use a helper, call `ssr.render(html, { state })` directly.

In Node, `createSsr` loads the wasm for you. Servers that bundle their code (Astro, SvelteKit, Next.js, and Nitro-based apps such as Nuxt, SolidStart, and TanStack Start) can't find it next to the bundle, so the examples pass `wasm` explicitly. Edge runtimes always need it passed in. See [Nitro and bundled servers](#nitro-and-bundled-servers).

### Astro

```sh
npm install @wc-toolkit/ssr @acme/ui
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
    "build:components": "<bundle wc/components.js as an IIFE into public/components.js>",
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
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import components from "../public/components.js?raw";
import manifest from "@acme/ui/ssr-manifest.json";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/ssr/wasm"));

const ssr = await createSsr({ wasm, components, manifest });

// Astro calls onRequest for every page. renderResponse rewrites the HTML that next() returns.
export const onRequest = async (context, next) => renderResponse(ssr, await next());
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

Static output (`output: "static"`) also works. Astro runs the middleware during `astro build`, so the prerendered HTML already contains the declarative shadow roots. [`examples/astro-app`](../examples/astro-app/README.md) builds both ways: `astro.config.mjs` is the server build, and `astro.static.config.mjs` is the static one.

### SvelteKit

The runnable app is [`examples/sveltekit`](../examples/sveltekit/README.md). It uses `@sveltejs/adapter-node` and the Vite build.

```sh
npm install @wc-toolkit/ssr @acme/ui @sveltejs/kit @sveltejs/adapter-node svelte
npm install -D vite
```

```js
// wc/components.js
import "@acme/ui";
```

```json
{
  "scripts": {
    "build:components": "<bundle wc/components.js as an IIFE into static/components.js>",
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
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import manifest from "@acme/ui/ssr-manifest.json";

const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "static/components.js"), "utf8");
  return createSsr({ wasm, components, manifest });
})();

// SvelteKit calls handle for every request. renderResponse rewrites the HTML that resolve() returns.
export const handle: Handle = async ({ event, resolve }) => renderResponse(await ssrPromise, await resolve(event));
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

`renderResponse` rewrites only `text/html` responses, and it renders with the default `state` passed to `createSsr`. For per-request props, pass a third argument: `renderResponse(ssr, response, { state: { "acme-card": { items } } })`. The state is keyed by tag and applies to every instance of that tag. `renderResponse` buffers the full response body, so do not use it on a streaming response.

### Next.js

The runnable app is [`examples/nextjs`](../examples/nextjs/README.md). The page is a root route handler, `app/route.ts`, because `renderResponse` can only rewrite HTML that a handler returns.

```sh
npm install @wc-toolkit/ssr @acme/ui next react react-dom
```

```js
// wc/components.js
import "@acme/ui";
```

```json
{
  "scripts": {
    "build:components": "<bundle wc/components.js as an IIFE into public/components.js>",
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

The route handler returns the page, and `renderResponse` rewrites it:

```ts
// app/route.ts
import { renderResponse } from "@wc-toolkit/ssr/middleware";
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

export async function GET() {
  return renderResponse(await ssrPromise, page());
}
```

Next.js middleware can't rewrite a page that Next renders itself, so serve the page from a route handler. The handler can be any `(Request) => Response` function, including one that proxies an upstream page.

### Cloudflare Workers

```sh
npm install @wc-toolkit/ssr @acme/ui
npm install -D wrangler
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
# Bundle src/components-entry.js as an IIFE into src/components.txt (any bundler works)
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
```

```js
// wc/components.js
import "@acme/ui";
```

```sh
# Bundle wc/components.js as an IIFE into dist/components.js (any bundler works)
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

The runnable app is [`examples/tanstack-start`](../examples/tanstack-start/README.md). It uses the Nitro deployment preset.

```sh
npm install @wc-toolkit/ssr @acme/ui @tanstack/react-start @tanstack/react-router nitro
npm install -D vite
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
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { ssrPromise } from "../lib/ssr";

// The response from next() is the page. renderResponse rewrites its HTML and keeps its status and headers.
const wcSsr = createMiddleware().server(async ({ next }) => {
  const result = await next();
  result.response = await renderResponse(await ssrPromise, result.response);
  return result;
});

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [wcSsr],
  };
});
```

Load the bundle at the end of `<body>`, after the markup (see [Hydration](hydration.md)), and use the tags in a route:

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

The runnable app is [`examples/analog`](../examples/analog/README.md). Analog's default server runs on Nitro, and the Nitro hooks don't document a way to rewrite the response body, so this example uses a custom server entry. The entry is a Fetchable module (`default export { fetch }`).

```sh
npm install @wc-toolkit/ssr @acme/ui @analogjs/router @analogjs/platform @analogjs/vite-plugin-angular h3 srvx
npm install -D vite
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

The runnable app is [`examples/solid-start`](../examples/solid-start/README.md). It uses SolidStart v2, which runs on Nitro.

```sh
npm install @solidjs/start nitro solid-js @wc-toolkit/ssr @acme/ui
npm install -D vite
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

SolidStart's `next()` resolves to `{ body }`, not a `Response`, with the status and headers on `event.res`. That's why `solidStartMiddleware` reads the body itself rather than calling `renderResponse`. It buffers the body and uses the renderer's default state; for request-specific state, use a custom middleware that calls `ssr.render(body, { state })` before returning the rewritten response.

### React Router (v8 framework mode)

The runnable app is [`examples/react-router`](../examples/react-router/README.md). It's a React Router v8 framework-mode app.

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

The runnable app is [`examples/nuxt`](../examples/nuxt/README.md).

```sh
npm install @wc-toolkit/ssr @acme/ui nuxt vue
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

The runnable site is [`examples/eleventy`](../examples/eleventy/README.md). Eleventy has no runtime server, so ssr runs as a build-time transform.

```sh
npm install @wc-toolkit/ssr @acme/ui
npm install -D @11ty/eleventy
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

Bundle the components into `public/components.js` with your bundler, then run `eleventy`. Each page is rendered with the default `state` from `createSsr`, because transforms receive only the HTML.

### AWS Lambda

The runnable handler is [`examples/aws-lambda`](../examples/aws-lambda/README.md). It uses the Node.js runtime, so the renderer loads its wasm from the package and no bundler is needed.

```js
// src/index.mjs
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";

const manifest = { "acme-counter": {} };
const pageHtml = '<acme-counter start="3"></acme-counter>';

const ssrPromise = readFile(new URL("../dist/components.js", import.meta.url), "utf8").then((components) =>
  createSsr({ components, manifest }),
);

export async function handler(event) {
  const ssr = await ssrPromise;
  const html = ssr.render(pageHtml);
  return { statusCode: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: html };
}
```

Create the renderer once, outside the handler, so warm invocations reuse it. Ship `node_modules/@wc-toolkit/ssr` in the deployment package, because the wasm file lives there. To cut cold-start time, build an artifact with `buildArtifact` (see [Precompiled components](../packages/ssr/README.md#precompiled-components)) and pass `artifact` instead of `components`.

### Static hosting on AWS (S3 and CloudFront)

Static output needs no runtime. Render at build time, then upload the files:

- Astro: `astro build --config astro.static.config.mjs` (see [`examples/astro-app`](../examples/astro-app/README.md)). Eleventy and other static generators work the same way, through their build-time transform.
- Upload `dist/` to an S3 bucket and serve it through a CloudFront distribution with the bucket as origin, using origin access control so the bucket stays private.

Only the build-time render is tested in this repository. The upload and CloudFront setup are not run here.

### Nitro and bundled servers

Two constraints came up in these examples:

- **No top-level `await` in Nitro server code.** Nitro compiles to an ES2019 target. Create the renderer in an async function (`const ssrPromise = (async () => { ... })()`) and await it inside a plugin or a middleware.
- **Read the wasm from the package.** A bundled server can't find `ssr_wasm.wasm` next to the bundled `@wc-toolkit/ssr` code. Read it from `node_modules/@wc-toolkit/ssr/dist/` and pass `wasm` to `createSsr`. `createSsr` uses the bundled wasm only when `wasm` is omitted.

### Bundler notes

Two details matter once a bundler handles your server code:

- Resolve the wasm through the package (`@wc-toolkit/ssr/wasm`, or `node_modules/@wc-toolkit/ssr/dist/`), not a relative path. A relative path points into `dist/` after bundling.
- Import component sources as text (`?raw` in Vite, or your bundler's text loader). Reading them from disk at runtime has the same problem.

## Component libraries

Lit, FAST, Stencil, and LWC use the same ssr calls as the examples above: bundle the components into one IIFE, pass the bundle and the manifest to `createSsr`, and render. Each library differs only in its build, its manifest, and its hydration mode:

| Library | Build change                                              | Manifest                                | Hydration |
| ------- | --------------------------------------------------------- | --------------------------------------- | --------- |
| Lit     | Server bundle with `isServer` set to `true`               | `cem analyze` (recognizes `LitElement`) | Replace   |
| FAST    | None                                                      | Hand-written SSR manifest entries       | Keep      |
| Stencil | `dist-custom-elements` target                             | `cem analyze` (recognizes `@Component`) | Replace   |
| LWC     | Rollup with `disableSyntheticShadowSupport`               | Hand-written SSR manifest entries       | Keep      |

### Other component frameworks

Preact, Svelte, Solid, and Vue components also render, as custom elements built from their own tooling. Their manifest entries get `domComplexity: "full"` from the plugins: from the framework import in a JavaScript or TypeScript file, and from the cem-generator plugin for Svelte components. Write the entry by hand, or use `@ssr full` on the class, when the plugins can't see the framework. The minimal tier doesn't provide the DOM APIs these runtimes use. On the minimal tier, Preact, Svelte, and Solid fail with an error, and Vue renders an empty shadow root with no error.

The fixtures are in [`examples/elements`](../examples/elements). Each one bundles its component into an IIFE, which the same `createSsr` call renders:

- Preact: `preact-custom-element` wraps a function component with `shadow: true`.
- Svelte: `<svelte:options customElement="svelte-counter" />`, compiled with `customElement: true`.
- Solid: `solid-element`'s `customElement`, compiled with `babel-preset-solid`.
- Vue: `defineCustomElement` with a render function.

Angular Elements connects without errors but renders nothing on the server yet, so it isn't supported. See the [Frameworks](../README.md#frameworks) table for the current list.

### Lit

Lit components re-render on connect and append a second copy of the markup, so this example uses replace mode and two builds of the same entry. Install the package and `lit`, which it lists as a peer dependency:

```sh
npm install @wc-toolkit/ssr @acme/lit-ui lit
```

```js
// wc/components.js
import "@acme/lit-ui";
```

The build needs two outputs from the same entry:

- **Client bundle** (`public/client.js`): a normal IIFE build, with `format: "iife"` and `target: "es2020"`.
- **Server bundle** (`dist/server.js`): the same entry, but with `isServer` set to `true`. With Vite, use library mode in a second config with `formats: ["iife"]` and `wcSsrVitePlugin()` from `@wc-toolkit/ssr/vite`, which sets the Lit alias and writes the artifact. With webpack, use `WcSsrWebpackPlugin` from `@wc-toolkit/ssr/webpack` in a one-chunk build. See [`examples/vite-components`](../examples/vite-components). Run `npx wc-ssr build wc/components.js --out-dir dist --lit`, which writes `dist/ssr-components.js` and a precompiled artifact. With esbuild, add `wcSsrEsbuildPlugin()` from `@wc-toolkit/ssr/build` to the build instead. Other bundlers can alias `lit-html/is-server.js` to a module that exports `export const isServer = true;`. Without the flag, browser-only code in Lit or in libraries that guard with `isServer` can fail during the render.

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
```

```js
// wc/components.js
import "@acme/fast-ui";
```

FAST hydrates in keep mode, so the page doesn't need the clearing script. One bundle serves both the server and the browser:

```sh
# Bundle wc/components.js as an IIFE into dist/components.js (any bundler works)
```

```js
// server.mjs
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
import packaged from "@acme/fast-ui/ssr-manifest.json" with { type: "json" };

const components = await readFile("dist/components.js", "utf8");

const manifest = {
  ...packaged,
  "acme-fast-counter": {
    framework: "fast",
    domComplexity: "full",
    dependencies: [],
    needsLightDomChildren: false,
    needsAncestorStack: false,
  },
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

Set `start` in the constructor so the first render has a value. If the package already includes SSR metadata for its FAST elements, drop the extra entry and use `packaged` directly.

### Stencil

Stencil libraries are published as built custom elements, so the consumer imports the package and calls the define function that the library exports. Check the library's docs for the name, which is `defineCustomElements` in many Stencil libraries:

```sh
npm install @wc-toolkit/ssr @acme/stencil-ui
```

```js
// wc/components.js
import { defineCustomElements } from "@acme/stencil-ui";

defineCustomElements();
```

```sh
# Bundle wc/components.js as an IIFE into dist/components.js (any bundler works)
```

If the package's SSR manifest includes entries for its Stencil elements (the analyzer recognizes the `@Component` decorator when the package is built), use it as-is; otherwise add entries by hand, as with FAST. Stencil appends a second copy of the markup on connect, so the page uses replace mode:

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

The package's manifest is used as-is when it has SSR metadata for its elements. If it doesn't, write the entry by hand, as with FAST. LWC keeps the server markup in keep mode, so the page needs no clearing script:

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

## Server frameworks

Each framework has a runnable example in `examples/`. `pnpm validate:examples` loads the nine apps in headless Chrome, and `pnpm test` starts the built servers and checks the HTML.

| Framework        | Example                                    | Hook or entry point                              | Checks                                |
| ---------------- | ------------------------------------------ | ------------------------------------------------ | ------------------------------------- |
| Astro            | [`astro-app`](../examples/astro-app)          | `renderResponse` in `src/middleware.js`          | Node test (server and static), browser |
| SvelteKit        | [`sveltekit`](../examples/sveltekit)          | `renderResponse` in `hooks.server.ts`            | Node test, browser                    |
| Next.js          | [`nextjs`](../examples/nextjs)                | `renderResponse` in a route handler              | Node test, browser                    |
| Nuxt             | [`nuxt`](../examples/nuxt)                    | `nitroRenderHook` on `render:response`           | Node test, browser                    |
| React Router v8  | [`react-router`](../examples/react-router)    | `renderResponse` in `entry.server.tsx`           | Node test, browser                    |
| TanStack Start   | [`tanstack-start`](../examples/tanstack-start) | `renderResponse` in `src/start.ts`              | Node test, browser                    |
| SolidStart v2    | [`solid-start`](../examples/solid-start)      | `solidStartMiddleware` in the middleware file    | Node test, browser                    |
| Analog           | [`analog`](../examples/analog)                | Custom server entry with `renderResponse`        | Node test, browser                    |
| 11ty (Eleventy)  | [`eleventy`](../examples/eleventy)            | `eleventyTransform` (build time)                 | Node test on built output, browser    |
| Cloudflare Workers | [`worker`](../examples/worker)              | `createSsr` with the wasm module                 | wrangler test (no client bundle)      |
| Vercel Edge Functions | [`vercel-edge`](../examples/vercel-edge) | `createSsr` with the `?module` wasm import      | Bundled test (not deployed)    |
| AWS Lambda       | [`aws-lambda`](../examples/aws-lambda)        | `handler` on the Node.js runtime                 | Node handler test (not deployed)      |

The examples import the in-repo `@wc-toolkit/ssr-example-ui` package, which defines the same tags as the `@acme/ui` placeholder used in the framework sections above.
