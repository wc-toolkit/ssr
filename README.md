# Web Components SSR (Server-Side Rendering)

Server-side rendering for Web Components. ssr renders each custom element on your page to Declarative Shadow DOM (`<template shadowrootmode="open">`), so the markup is visible before any JavaScript runs.

It works with Vanilla, Lit, FAST, Stencil, and LWC components. The renderer is a QuickJS engine compiled to WebAssembly, so it runs on Node, Bun, Deno, and Cloudflare Workers.

> **Alpha.** The API may change before 1.0. Please report problems in the issue tracker.

## Which setup do I need?

| You are | Start here |
| --- | --- |
| Rendering plain custom elements | [Quick start](#quick-start) |
| Rendering Lit, FAST, Stencil, LWC, or Preact, Solid, Svelte, or Vue elements | [Frameworks](#frameworks). Lit needs a server bundle: `wc-ssr build --lit` |
| Writing the manifest | [Add a manifest](#add-a-manifest-optional) |
| Building a component library | [Component library presets](packages/ssr/README.md#component-library-presets) |
| Running on Cloudflare Workers or Vercel Edge | [Edge runtimes](packages/ssr/README.md#edge-runtimes) |

## Quick start

This takes about five minutes and needs Node 24 or later.

### 1. Install

```sh
npm install @wc-toolkit/ssr
```

### 2. Bundle your components

Put your components in one entry file, and bundle it into a single IIFE script, `dist/components.js`. Any bundler that can emit an IIFE works; this example uses esbuild. It defines one element, `<my-counter>`:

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
npx esbuild wc/components.js --bundle --format=iife --outfile=dist/components.js
```

The bundle must be an IIFE (`format: "iife"`) that runs the `customElements.define` calls, with the output at `dist/components.js`. If your components come from an npm package, import the package in the entry file instead of defining them there.

### 3. Render a page

```js
// server.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";

const components = await readFile("dist/components.js", "utf8");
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

Each framework has its own setup. See [Frameworks](#frameworks).

## Add a manifest (optional)

Without a manifest, every element renders as `minimal`, a small DOM shim that handles simple components. A manifest adds per-element metadata that tells the renderer how to handle each component. Add one when any of these apply:

- **Framework components need the full DOM.** The plugins set `domComplexity: "full"` for Lit, FAST, and Stencil components. Preact, Solid, Svelte, and Vue custom elements need `domComplexity: "full"` in their manifest entry. The plugins set it when they can see the framework import (the table notes where that applies). On the minimal tier Preact, Solid, and Svelte throw, and Vue renders an empty shadow root with no error.
- **Some components use browser-only APIs.** Components that call `getContext` without a guard are marked `client-only`. The renderer leaves them for the browser, instead of failing the whole page. `requestAnimationFrame` runs callbacks as microtasks, `localStorage` and `sessionStorage` are empty in-memory stores that reset for each render, and `ResizeObserver` and `IntersectionObserver` are stubbed as no-ops, since their callbacks do not run during a server render.
- **Components nest other elements or read their children.** `dependencies` renders nested custom elements inside the shadow root. `needsLightDomChildren` and `needsAncestorStack` give the component its light DOM children and ancestor chain, so `this.children`, `closest()`, and `parentElement` return real values.
- **Components have static styles.** On the minimal tier, `staticStyles` puts the CSS in the shadow template, so the first paint is styled.
- **You want an allowlist.** A manifest limits rendering to the elements it lists. Any element without an entry is left for the client.
- **You need to override a tier.** Add `@ssr client-only`, `@ssr full`, or `@ssr minimal` to a component class's JSDoc. Both plugins read it and it overrides the detected mode.

Writing these entries by hand is possible but error-prone. The plugins derive them from your source, and the CEM Generator plugin also follows base classes across files.

Write the manifest with one of the two plugins from [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md). Pick the one that matches your manifest tool.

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

Run `cem analyze` (or your cem-generator build). The SSR manifest is written to `./ssr-manifest.json`. Pass it to `createSsr`:

```js
import manifest from "./ssr-manifest.json" with { type: "json" };

const ssr = await createSsr({ components, manifest });
```

A Custom Elements Manifest has no SSR metadata, so pass the SSR manifest, not `custom-elements.json`. To write the SSR manifest somewhere else, set the plugin's `output` option, or pass `false` to write none. The [plugin README](packages/cem-ssr-metadata/README.md) covers the rules.

## API

### `createSsr(options)`

Returns a renderer. Create it once at startup and reuse it for every request.

| Option       | Type                                                          | Notes                                                                                                                                      |
| ------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `components` | `string`                                                      | The bundled component JavaScript. Required unless `artifact` is given.                                                                     |
| `artifact`   | `Uint8Array`                                                  | Precompiled components from `compileComponents`, to skip compiling at startup. See [Precompiled components](packages/ssr/README.md#precompiled-components). |
| `manifest`   | `object` or `string`                                          | Optional. Without it, every element renders as `minimal`. With it, only the elements it lists are rendered.                                 |
| `state`      | `Record<string, unknown>`                                     | Default props, keyed by tag name. Applied to every instance of that element.                                                                |
| `wasm`       | `WebAssembly.Module`, `BufferSource`, or a promise for either | Optional on Node, which loads the bundled module for you. Required on edge runtimes such as Cloudflare Workers. See [Edge runtimes](docs/frameworks.md#cloudflare-workers). |
| `limits`     | `{ timeoutMs, memoryBytes }`                                  | Optional. Caps each render's time and memory. Defaults: `5000` ms and 64 MiB. Set either to `false` to turn it off.                        |
| `onWarning`  | `(message) => void` or `false`                                | Optional. Called once per tag a render leaves for the client because the manifest doesn't list it. Defaults to `console.warn`. `false` turns it off. |

### `ssr.render(html, options?)`

Returns the page with each declared element rendered. Pass `{ state }` to override the default props for one request:

```js
const html = ssr.render(page, { state: { "my-counter": { start: 7 } } });
```

### Errors

The renderer throws `SsrError`, including when a render runs past its time or memory limit. A failed render doesn't affect the next one.

### More

The [`@wc-toolkit/ssr` README](packages/ssr/README.md) covers precompiled components, the framework middleware, component library presets (`createPreset`), and the edge-runtime wasm setup.

## Hydration

The server markup is correct. What the client bundle does with it is a page decision:

- **Keep** (default): the server markup stays. Use this for FAST and LWC. Components that re-render on connect replace it.
- **Replace**: include `clearServerShadowRootsScript`, exported from `@wc-toolkit/ssr`, before your client bundles. It empties each declarative shadow root so the component renders once. Use this for Lit and Stencil, which otherwise append a second copy of the markup. The props in `state` must match what the client renders.

```js
import { clearServerShadowRootsScript } from "@wc-toolkit/ssr";

const html = ssr.render(`<!doctype html>
<html>
  <body>
    <my-counter start="3"></my-counter>
    ${clearServerShadowRootsScript}
    <script src="/components.js"></script>
  </body>
</html>`);
```

Recommendation: keep for FAST and LWC, replace for Lit and Stencil, and either for Vanilla components, depending on whether they re-render on connect.

Whichever mode you pick, load the component bundle after the markup, at the end of `<body>`. If the bundle runs first, each component attaches its shadow root before the parser reaches the server's `<template shadowrootmode>`. The browser then discards the server's copy and logs "A second declarative shadow root cannot be created on a host." Components that create their shadow root in `connectedCallback` should reuse an existing one, as the example above does: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`.

## Frameworks

| Framework        | Status                     | Example                                    | Notes                                                                                                      |
| ---------------- | -------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Vanilla          | Works, minimal and full    | [Quick start](#quick-start)                | Plain custom elements. Minimal tier by default.                                                            |
| Lit              | Works, full tier           | [Guide](docs/frameworks.md#lit)            | Build the server bundle with `wc-ssr build --lit`, which sets `isServer` to `true`. Use replace mode.                                   |
| FAST             | Works, full tier           | [Guide](docs/frameworks.md#fast)           | Set `start` in the constructor. Keep mode.                                                                 |
| Stencil          | Works, full tier           | [Guide](docs/frameworks.md#stencil)        | Build with Stencil's `dist-custom-elements` target. Replace mode.                                          |
| LWC              | Works, full tier           | [Guide](docs/frameworks.md#lwc)            | Build with `@lwc/rollup-plugin`, synthetic shadow disabled. Keep mode.                                     |
| Preact           | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | The plugins set `domComplexity: "full"`. The minimal tier lacks `CustomEvent`.                                         |
| Svelte           | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Compile with `customElement: true`. The plugins don't read `.svelte` sources, so write the manifest entry by hand with `domComplexity: "full"`.                                       |
| Solid            | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Built with `solid-element`. The plugins set `domComplexity: "full"`.                                                   |
| Vue              | Works, full tier (fixture) | [`examples/elements`](examples/elements)   | Built with `defineCustomElement`. The plugins set `domComplexity: "full"`. The minimal tier renders an empty shadow root with no error. |
| Angular Elements | Not yet                    | None                                       | Connects without errors but renders nothing on the server. Tracked by a skipped test in `tests/elements.test.mjs`. |

Components on the full tier need `domComplexity: "full"` in their manifest entry. The table notes where that applies. The plugins set it automatically for components whose file imports Preact, Solid, Svelte, or Vue, including elements defined without a class. The tier applies to the whole document, so one such element makes every element on that page render on the full tier, at about 9 ms per render instead of about 0.25 ms. See [performance results](docs/performance-results.md#mixed-pages-one-full-tier-element).

When a manifest is given, a render that finds a custom element the manifest doesn't list logs a warning once per tag, since that element is left for the client.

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
| [`@wc-toolkit/ssr`](packages/ssr/README.md)                              | Render pages. Public API, middleware, and the wasm path.          |
| [`@wc-toolkit/cem-ssr-metadata`](packages/cem-ssr-metadata/README.md)    | Writes the SSR manifest, with rendering metadata for each element.  |

## Documentation

- [Framework guides](docs/frameworks.md): setup for each framework, and the server framework examples.
- [`@wc-toolkit/ssr` README](packages/ssr/README.md): the full API, precompiled components, and component library presets.
- [How ssr works](EXPLAINER.md): design, render pipeline, and tier selection.
- [`docs/engine.md`](docs/engine.md): rendering rules, lifecycle behavior, and full-tier workarounds.
- [SSR comparison](docs/ssr-comparison.md): how other renderers work and how they differ.
- [`BENCHMARKS.md`](BENCHMARKS.md): benchmark results.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow. Each package has its own `CONTRIBUTING.md`.
