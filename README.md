# Web Components SSR (Server-Side Rendering)

Server-side rendering for Web Components. ssr renders each custom element on your page to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the markup is visible before any JavaScript runs.

It works with Vanilla, Lit, FAST, Stencil, LWC, and Preact, Solid, Svelte, and Vue elements. The renderer is a QuickJS engine compiled to WebAssembly, so it runs on Node, Bun, Deno, and Cloudflare Workers.

> **Alpha.** The API may change before 1.0. Please report problems in the issue tracker.

## Which setup do I need?

| You are | Start here |
| --- | --- |
| Adding SSR to an existing app (or setting it up with an agent) | [Existing-app setup](docs/agent-setup.md) |
| Rendering plain custom elements in a new server | [Quick start](#quick-start) |
| Using a component library that ships an SSR preset | [Library presets](docs/library-presets.md) |
| Hydrating the client after the server render | [Hydration](docs/hydration.md) |
| Rendering Lit, FAST, Stencil, LWC, Preact, Solid, Svelte, or Vue elements | [Frameworks](#frameworks) |
| Writing the manifest | [Manifest](docs/manifest.md) |
| Building components with Vite, webpack, or esbuild | [Component bundle guide](docs/component-bundles.md) |
| Building a component library | [Library preset guide](docs/library-presets.md) |
| Running on Cloudflare Workers or Vercel Edge | [Worker recipe](docs/frameworks.md#cloudflare-workers) and [Vercel Edge example](examples/vercel-edge/README.md) |
| Checking what a limit or gap means for your components | [Limits](docs/limits.md) |

## Quick start

This takes about five minutes and needs Node 24 or later. Once the three files below exist, the whole path is three commands:

```sh
npm install @wc-toolkit/ssr esbuild
npx wc-ssr build wc/components.js
node server.mjs
```

The steps below show each part. To write these files for you, run `npx wc-ssr init`. Add `--bundler vite`, `webpack`, or `esbuild` if your project uses one of those.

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

- **Vite**: `wcSsrVitePlugin()` from `@wc-toolkit/ssr/vite`, in a library-mode build with `formats: ["iife"]`. See the [component bundle guide](docs/component-bundles.md#vite).
- **webpack**: `new WcSsrWebpackPlugin()` from `@wc-toolkit/ssr/webpack`, in a build with one chunk. See the [component bundle guide](docs/component-bundles.md#webpack).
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

## Frameworks

| Framework        | Status                     | Example                                    | Notes                                                                                                      |
| ---------------- | -------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Vanilla          | Works, minimal and full    | [Quick start](#quick-start)                | Plain custom elements. Minimal tier by default.                                                            |
| Lit              | Works, full tier           | [Guide](docs/frameworks.md#lit)            | `wc-ssr build` sets Lit's `isServer` flag from the manifest, or by default when no manifest is present. Replace mode. |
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

## API

The main functions are `createSsr(options)`, which returns a renderer, and `ssr.render(html, { state })`. Create the renderer once at startup and reuse it for every request. `renderResponse(ssr, response, { state })` applies request-specific state when rewriting an HTML response. Errors are thrown as `SsrError`.

The full option table, the CLI, precompiled components, presets, and the middleware are in the [`@wc-toolkit/ssr` README](packages/ssr/README.md).

## Packages

| Package                                                                  | Purpose                                                           |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| [`@wc-toolkit/ssr`](packages/ssr/README.md)                              | Render pages, the `wc-ssr` CLI, middleware, and the wasm path.    |
| [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md)    | Writes the SSR manifest, with rendering metadata for each element. |

## Documentation

- [Existing-app setup](docs/agent-setup.md): a focused workflow for developers and agents integrating SSR into an existing app.
- [Component bundle guide](docs/component-bundles.md): CLI, bundler plugins, artifacts, and diagnostics.
- [Library preset guide](docs/library-presets.md): publish a batteries-included SSR entry from a component package.
- [Framework guides](docs/frameworks.md): setup for each framework, and the server framework examples.
- [Manifest](docs/manifest.md), [Hydration](docs/hydration.md), and [Limits](docs/limits.md).
- [`@wc-toolkit/ssr` README](packages/ssr/README.md): the full API, the CLI, precompiled components, hydration, and component library presets.
- [`@wc-toolkit/cem-ssr-metadata` README](packages/cem-ssr-metadata/README.md): the manifest plugins and the classification rules.
- [How ssr works](EXPLAINER.md): design, render pipeline, and tier selection.
- [`docs/engine.md`](docs/engine.md): rendering rules, lifecycle behavior, and full-tier workarounds.
- [SSR comparison](docs/ssr-comparison.md): how other renderers work and how they differ.
- [`BENCHMARKS.md`](BENCHMARKS.md): benchmark results.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow. Each package has its own `CONTRIBUTING.md`.
