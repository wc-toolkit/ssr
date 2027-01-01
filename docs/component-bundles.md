# Build component bundles for SSR

The renderer needs one IIFE bundle that registers the elements you want to render. Use a server build, not a browser-only bundle. For Lit, the server build must set `isServer` to `true`.

## Fast path: `wc-ssr build`

Install esbuild alongside the package, then build the component entry:

```sh
npm install @wc-toolkit/ssr esbuild
npx wc-ssr build wc/components.js
```

The command writes `dist/ssr-components.js` and `dist/ssr-components.wcssr`. When `ssr-manifest.json` is present, it uses that manifest and enables Lit's server flag when it lists Lit components. Without a manifest, it uses the full tier and enables Lit's server flag by default. The doctor runs when a manifest is present.

The entry must be JavaScript. Compile `.svelte`, `.vue`, or other component sources with their framework compiler first, then bundle the compiled entry.

## Use a bundle from another build

If Vite, webpack, or another tool already writes the server bundle, compile the artifact separately:

```sh
npx wc-ssr artifact dist/ssr-components.js
```

The input must be a single IIFE that calls `customElements.define`. The artifact skips source compilation on the first render; it does not replace the component bundle.

On Node, `buildArtifact` can create the artifact after another build tool writes the bundle:

```js
import { buildArtifact } from "@wc-toolkit/ssr/build";

await buildArtifact({ input: "dist/ssr-components.js", output: "dist/ssr-components.wcssr" });
```

At startup, read the artifact and pass it instead of `components`. For other runtimes, use `compileComponents({ wasm, components })` at build time and store the returned bytes. Artifacts are trusted build output and must be rebuilt after upgrading the SSR package.

## Vite

Use `wcSsrVitePlugin()` in a server-only library-mode build that emits one IIFE chunk:

```js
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

The plugin enables Lit's server flag, stubs supported browser globals, writes the artifact beside the bundle, and runs the doctor when a manifest is present. Avoid dynamic imports so the build stays one chunk. Options are `lit` (default `true`), `artifact` (default `true`), and `manifest` (default `"ssr-manifest.json"`). See the [Vite component example](../examples/vite-components/README.md).

## webpack

Use `WcSsrWebpackPlugin` and constrain the build to one JavaScript chunk:

```js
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

The plugin enables Lit's server flag, adds supported browser-global stubs, emits the artifact, and reports doctor findings. Options are `lit`, `artifact`, and `manifest`, with the same defaults as the Vite plugin. See the [webpack component example](../examples/webpack-components/README.md).

## esbuild

Add `wcSsrEsbuildPlugin()` to a build that uses `outfile` and emits an IIFE:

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

The plugin enables Lit's server flag, applies supported browser-global stubs, writes a `.wcssr` artifact, and runs the doctor. Use `outfile`, not `outdir`, and leave `write` enabled. Options are `lit`, `artifact`, `manifest`, and `stubs`, with the same defaults as the other plugins.

## Browser globals and diagnostics

The CLI and build plugins detect browser globals that the selected rendering tier does not provide. When available, they add safe stubs for `matchMedia`, `getComputedStyle`, `requestIdleCallback`, `cancelIdleCallback`, `scrollTo`, `scrollBy`, `alert`, `confirm`, and `prompt`.

Unsupported globals are reported; code that reaches one will still fail during rendering. Stubs only fill missing globals, so a bundle-provided polyfill wins. Set `stubs: false` on the build helper or plugin to disable them.

Run the doctor directly to check a manifest, bundle, and optional page:

```sh
npx wc-ssr doctor \
  --manifest ssr-manifest.json \
  --components dist/ssr-components.js \
  --html page.html
```

It reports manifest tags missing from the bundle, bundle tags left for the client, full-tier cost, unsupported browser globals, and whether the sample page renders. It exits nonzero on errors. Static scans can flag a global referenced only on a path that never runs; the doctor does not execute the component to inspect that path.

## Bundle requirements

- Bundle only the components the server needs, including their registration code.
- The manifest limits which tags render, but does not tree-shake the bundle.
- For Lit, use `wc-ssr build --lit` or one of the plugins so `isServer` is true.
- Keep the browser bundle separate when the framework or component library needs a different build.
- For a reusable component package, ship the bundle as a string module; don't read a file relative to a server bundle at runtime. See [Library presets](library-presets.md).
