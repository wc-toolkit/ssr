# Manifest

The manifest tells the renderer how to handle each element. Most projects generate it with a CEM plugin. This page covers when you need one, how to write it, and how the plugins choose each value.

Without a manifest, every element renders as `minimal`, a small DOM shim that handles simple components. The manifest is `ssr-manifest.json`, written by your manifest tool from the component source. It adds per-element metadata: the DOM tier, nested elements, light DOM and ancestor access, and static styles. It also limits rendering to the elements it lists. Any element without an entry is left for the client.

Write it with one of the plugins in [`@wc-toolkit/cem-ssr-metadata`](../packages/cem-ssr-metadata/README.md):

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

Run `cem generate` for the cem-generator config, or `cem analyze` for the analyzer config. Each run writes the SSR manifest to `./ssr-manifest.json`. A Custom Elements Manifest has no SSR metadata, so pass the SSR manifest, not `custom-elements.json`.

Pass the manifest to `createSsr`:

```js
import manifest from "./ssr-manifest.json" with { type: "json" };

const ssr = await createSsr({ components, manifest });
```

Editors can check the file against the schema, which ships with the package at `@wc-toolkit/cem-ssr-metadata/ssr-manifest.schema.json`. In VS Code, add it under `json.schemas` for `ssr-manifest.json`.

The plugins set the DOM tier from the source. Components that need a real DOM tree get `domComplexity: "full"`: Lit, FAST, and Stencil, and any element from a file that imports Preact, Solid, Svelte, or Vue. Svelte and other non-script components that the cem-generator plugins declare get the same tier. You can override the tier per class with `@ssr client-only`, `@ssr full`, or `@ssr minimal` in the class's JSDoc. See the [metadata README](../packages/cem-ssr-metadata/README.md) for setup and the [classification reference](manifest-classification.md) for detailed rules.

The tier applies to the whole page. One full-tier element makes every element on that page render on the full tier, at about 9 ms per render instead of about 0.25 ms. See [performance results](performance-results.md#mixed-pages-one-full-tier-element).

