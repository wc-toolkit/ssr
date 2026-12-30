# Web Components SSR (Server-Side Rendering)

Server-side rendering for Web Components. ssr renders each custom element on your page to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the markup is visible before any JavaScript runs.

It works with Vanilla, Lit, FAST, Stencil, LWC, and Preact, Solid, Svelte, and Vue elements. The renderer is a QuickJS engine compiled to WebAssembly, so it runs on Node, Bun, Deno, and Cloudflare Workers.

> **Alpha.** The API may change before 1.0. Please report problems in the issue tracker.

## Which setup do I need?

| You are | Start here |
| --- | --- |
| Rendering plain custom elements | [Quick start](#quick-start) |
| Rendering Lit, FAST, Stencil, LWC, Preact, Solid, Svelte, or Vue elements | [Frameworks](#frameworks) |
| Writing the manifest | [Manifest](#manifest) |
| Building components with Vite, webpack, or esbuild | [Vite](packages/ssr/README.md#vite), [webpack](packages/ssr/README.md#webpack), and [esbuild](packages/ssr/README.md#esbuild) plugins |
| Building a component library | [Component library presets](packages/ssr/README.md#component-library-presets) |
| Running on Cloudflare Workers or Vercel Edge | [Edge runtimes](packages/ssr/README.md#edge-runtimes) |

## Quick start

This takes about five minutes and needs Node 24 or later. Once the three files below exist, the whole path is three commands:

```sh
npm install @wc-toolkit/ssr esbuild
npx wc-ssr build wc/components.js
node server.mjs
```

The steps below show each part.

### 1. Install

```sh
npm install @wc-toolkit/ssr esbuild
```

`esbuild` is the bundler that `wc-ssr build` uses. It's an optional peer dependency, so install it alongside the package.

### 2. Build your components

Put your components in one entry file. This one defines `<my-counter>`:

```js
// wc/components.js
class MyCounter extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = `<p>Count: ${this.getAttribute("start") ?? 0}</p>`;
  }
}

customElements.define("my-counter", MyCounter);
```

```sh
npx wc-ssr build wc/components.js
```

This writes `dist/ssr-components.js`, the server bundle, and `dist/ssr-components.wcssr`, a precompiled artifact. If your components come from an npm package, import the package in the entry file instead of defining them there.

### 3. Render a page

```js
// server.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";

const components = await readFile("dist/ssr-components.js", "utf8");
const ssr = await createSsr({ components });

const page = `<!doctype html>
<html>
  <body>
    <my-counter start="3"></my-counter>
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
  res.end(ssr.render(page));
}).listen(3000);
```

```sh
node server.mjs
```

Open http://localhost:3000. View the page source: `<my-counter>` contains a `<template shadowrootmode="open">` with `Count: 3` already in it.

To check a project, run `npx wc-ssr doctor`. It compares the manifest with the server bundle and renders a page if you pass `--html`. `wc-ssr build` runs the same checks when it finds a manifest.

## Bundlers

If your project already builds with a bundler, add the matching plugin to the server build instead of running `wc-ssr build`. Each one sets Lit's `isServer` flag, stubs the browser globals the tier doesn't provide, writes `ssr-components.wcssr`, and runs the doctor. Use a build that writes one IIFE file.

- **Vite**: `wcSsrVitePlugin()` from `@wc-toolkit/ssr/vite`, in a library-mode build with `formats: ["iife"]`. See [Vite](packages/ssr/README.md#vite).
- **webpack**: `new WcSsrWebpackPlugin()` from `@wc-toolkit/ssr/webpack`, in a build with one chunk. See [webpack](packages/ssr/README.md#webpack).
- **esbuild**: `wcSsrEsbuildPlugin()` from `@wc-toolkit/ssr/build`, in a build with `outfile`:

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

## Manifest

Without a manifest, every element renders as `minimal`, a small DOM shim that handles simple components. The manifest is `ssr-manifest.json`, written by your manifest tool from the component source. It adds per-element metadata: the DOM tier, nested elements, light DOM and ancestor access, and static styles. It also limits rendering to the elements it lists. Any element without an entry is left for the client.

Write it with one of the plugins in [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md):

**cem-generator** (recommended, follows base classes across files):

```js
// cem-generator.config.mjs
import { ssrMetadataGeneratorPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

export default {
  tsConfigPath: "tsconfig.json",
  plugins: [ssrMetadataGeneratorPlugin()],
};
```

**Custom Elements Manifest Analyzer** (one file at a time):

```js
// custom-elements-manifest.config.mjs
import { ssrMetadataAnalyzerPlugin } from "@wc-toolkit/cem-ssr-metadata";

export default {
  globs: ["src/components/**/*.{js,ts}"],
  outdir: ".",
  plugins: [ssrMetadataAnalyzerPlugin()],
};
```

Run `cem analyze` (or your cem-generator build). The SSR manifest is written to `./ssr-manifest.json`. A Custom Elements Manifest has no SSR metadata, so pass the SSR manifest, not `custom-elements.json`.

Pass the manifest to `createSsr`:

```js
import manifest from "./ssr-manifest.json" with { type: "json" };

const ssr = await createSsr({ components, manifest });
```

Editors can check the file against the schema, which ships with the package at `@wc-toolkit/cem-ssr-metadata/ssr-manifest.schema.json`. In VS Code, add it under `json.schemas` for `ssr-manifest.json`.

The plugins set the DOM tier from the source. Components that need a real DOM tree get `domComplexity: "full"`: Lit, FAST, and Stencil, and any element from a file that imports Preact, Solid, Svelte, or Vue. Svelte and other non-script components that the cem-generator plugins declare get the same tier. You can override the tier per class with `@ssr client-only`, `@ssr full`, or `@ssr minimal` in the class's JSDoc. The [plugin README](packages/cem-ssr-metadata/README.md) covers the rules.

The tier applies to the whole page. One full-tier element makes every element on that page render on the full tier, at about 9 ms per render instead of about 0.25 ms. See [performance results](docs/performance-results.md#mixed-pages-one-full-tier-element).

## Hydration

The server markup is correct. What the client bundle does with it is a page decision. `head()` on a preset and `hydrationScript()` return the script for you, and the default picks the right one for the manifest:

- **Auto** (default): the replace script when the manifest lists a Lit or Stencil element, since those append a second copy of their markup without it. Otherwise nothing, so the server markup stays.
- **Keep**: the server markup stays. FAST and LWC keep it.
- **Replace**: `clearServerShadowRootsScript` empties each declarative shadow root before the components run.

Place the hydration script before the client bundles, and load the bundles at the end of `<body>`. If a bundle runs first, the browser discards the server's copy and logs "A second declarative shadow root cannot be created on a host." Components that create their shadow root in `connectedCallback` should reuse an existing one: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`. The props in `state` must match what the client renders. The [`@wc-toolkit/ssr` README](packages/ssr/README.md#hydration) has the details.

## API

The main functions are `createSsr(options)`, which returns a renderer, and `ssr.render(html, { state })`. Create the renderer once at startup and reuse it for every request. Errors are thrown as `SsrError`.

```js
const html = ssr.render(page, { state: { "my-counter": { start: 7 } } });
```

The [`@wc-toolkit/ssr` README](packages/ssr/README.md) has the full option table: `components`, `artifact`, `manifest`, `state`, `wasm`, `limits`, and `onWarning`. It also covers precompiled components, the CLI, component library presets, and the framework middleware.

## Frameworks

| Framework        | Status                     | Example                                    | Notes                                                                                                      |
| ---------------- | -------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Vanilla          | Works, minimal and full    | [Quick start](#quick-start)                | Plain custom elements. Minimal tier by default.                                                            |
| Lit              | Works, full tier           | [Guide](docs/frameworks.md#lit)            | `wc-ssr build` sets Lit's `isServer` flag to `true` when the manifest lists a Lit element. Replace mode.   |
| FAST             | Works, full tier           | [Guide](docs/frameworks.md#fast)           | Set `start` in the constructor. Keep mode.                                                                 |
| Stencil          | Works, full tier           | [Guide](docs/frameworks.md#stencil)        | Build with Stencil's `dist-custom-elements` target. Replace mode.                                          |
| LWC              | Works, full tier           | [Guide](docs/frameworks.md#lwc)            | Build with `@lwc/rollup-plugin`, synthetic shadow disabled. Keep mode.                                     |
| Preact           | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Full tier set by the plugins from the framework import. The minimal tier lacks `CustomEvent`.               |
| Svelte           | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Compile with `customElement: true`, and declare the elements with the cem-generator Svelte plugin. Full tier set automatically. |
| Solid            | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Built with `solid-element`. Full tier set by the plugins from the framework import.                         |
| Vue              | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Built with `defineCustomElement`. Full tier set by the plugins from the framework import. The minimal tier renders an empty shadow root with no error. |
| Angular Elements | Not yet                    | None                                       | Connects without errors but renders nothing on the server. Tracked by a skipped test in `tests/elements.test.mjs`. |

When a render finds a custom element that the manifest doesn't list, it logs a warning once per tag, since that element is left for the client.

### Server frameworks

Runnable apps for Astro, SvelteKit, Next.js, Nuxt, React Router, TanStack Start, SolidStart, Analog, 11ty, Cloudflare Workers, Vercel Edge, and AWS Lambda are in [`examples/`](examples). The [framework guides](docs/frameworks.md) explain each one, with the code.

Static output works too. Astro and 11ty can render at build time, so the prerendered HTML already contains the shadow roots.

## Limits

- **No event listeners or timers on the server.** Listeners never fire, `dispatchEvent` is a no-op, and `setTimeout` and `setInterval` accept calls but never run. Fetch data before the render and pass it in `state`.
- **No `@consume` context.**
- **Dependency nesting depth is limited to 15.** Self-rendering components recurse until the stack overflows.
- **`Intl` covers only `NumberFormat`.** Date and time formatting are not available yet.
- **Full-tier `<style>` elements have an empty `sheet`.** Components that read parsed CSS rules on the server see none.
- **Tested runtimes:** Node 24, Bun 1.3, Deno 2.9, and Cloudflare Workers (`workerd`). Other hosts haven't been run.
- **Vercel Edge** is checked with a local bundle and handler run, not a deployed function. The AWS Lambda handler is checked by calling it in Node, not by deploying.

Details are in [docs/engine.md](docs/engine.md).

## Packages

| Package                                                                  | Purpose                                                           |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| [`@wc-toolkit/ssr`](packages/ssr/README.md)                              | Render pages, the `wc-ssr` CLI, middleware, and the wasm path.    |
| [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md)    | Writes the SSR manifest, with rendering metadata for each element. |

## Documentation

- [Framework guides](docs/frameworks.md): setup for each framework, and the server framework examples.
- [`@wc-toolkit/ssr` README](packages/ssr/README.md): the full API, the CLI, precompiled components, hydration, and component library presets.
- [`@wc-toolkit/cem-ssr-metadata` README](packages/cem-ssr-metadata/README.md): the manifest plugins and the classification rules.
- [How ssr works](EXPLAINER.md): design, render pipeline, and tier selection.
- [`docs/engine.md`](docs/engine.md): rendering rules, lifecycle behavior, and full-tier workarounds.
- [SSR comparison](docs/ssr-comparison.md): how other renderers work and how they differ.
- [`BENCHMARKS.md`](BENCHMARKS.md): benchmark results.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow. Each package has its own `CONTRIBUTING.md`.
