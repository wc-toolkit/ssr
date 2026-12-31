# @wc-toolkit/cem-ssr-metadata

This package writes `ssr-manifest.json`, the metadata file that tells `@wc-toolkit/ssr` how to render each custom element. It adds SSR metadata to a separate manifest; the Custom Elements Manifest (CEM) stays unchanged.

## Choose your manifest tool

| Use this when | Import | What it does |
| --- | --- | --- |
| **CEM Generator (recommended)** | `@wc-toolkit/cem-ssr-metadata/generator` | Resolves base classes across files and applies inherited metadata. Requires cem-generator 1.x. |
| Custom Elements Manifest Analyzer | `@wc-toolkit/cem-ssr-metadata` | Fallback for projects already using `cem analyze`. Classifies one file at a time. |

Install this package with the CEM tool and CLI your project already uses. The analyzer and generator integrations are optional peer dependencies; you only need the integration you choose.

## Quick start: CEM Generator

Add the plugin to `cem-generator.config.mjs`:

```js
import { ssrMetadataGeneratorPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

export default {
  tsConfigPath: "tsconfig.json",
  plugins: [ssrMetadataGeneratorPlugin()],
};
```

Run `cem generate`. The plugin writes `ssr-manifest.json` in the working directory by default. Set `output` to choose another path:

```js
plugins: [ssrMetadataGeneratorPlugin({ output: "dist/ssr-manifest.json" })]
```

The generator uses cem-generator's TypeScript API and checker. It does not depend on a specific TypeScript version; use cem-generator 1.x, which provides the required API.

## Alternative: Custom Elements Manifest Analyzer

Use the analyzer when your project already runs `cem analyze` and you can't switch to cem-generator:

```js
// custom-elements-manifest.config.mjs
import { ssrMetadataAnalyzerPlugin } from "@wc-toolkit/cem-ssr-metadata";

export default {
  globs: ["src/**/*.{js,ts}"],
  outdir: ".",
  plugins: [ssrMetadataAnalyzerPlugin({ output: "ssr-manifest.json" })],
};
```

Run `cem analyze`. The analyzer writes the SSR manifest during `packageLinkPhase`, after it knows every tag. Because it processes one file at a time, it cannot follow a base class defined in another file.

## The output manifest

The SSR manifest is a JSON object keyed by custom-element tag. It is separate from `custom-elements.json`:

```json
{
  "my-card": {
    "framework": "vanilla",
    "domComplexity": "minimal",
    "dependencies": [],
    "needsLightDomChildren": false,
    "needsAncestorStack": false
  }
}
```

The renderer only renders tags listed in the manifest; other elements are left for the client. Pass the manifest object or its JSON text to `createSsr`:

```js
const ssr = await createSsr({ components, manifest });
```

The schema is exported at `@wc-toolkit/cem-ssr-metadata/ssr-manifest.schema.json` for editor completion and validation. In VS Code, map it to `ssr-manifest.json` under `json.schemas`.

## Metadata fields

Each manifest entry can include:

```ts
interface SsrMetadata {
  framework: "lit" | "fast" | "stencil" | "vanilla";
  domComplexity: "minimal" | "full" | "client-only";
  dependencies: string[];
  needsLightDomChildren: boolean;
  needsAncestorStack: boolean;
  staticStyles?: string;
}
```

To force a tier, add `@ssr client-only`, `@ssr full`, or `@ssr minimal` to a class's JSDoc. See the [classification reference](../../docs/manifest-classification.md) for detection rules, inheritance, and limits.

## Exports

| Import | Export | Purpose |
| --- | --- | --- |
| `@wc-toolkit/cem-ssr-metadata` | `ssrMetadataAnalyzerPlugin`, `reduceManifest`, `writeReducedManifest` | Analyzer integration and manifest utilities |
| `@wc-toolkit/cem-ssr-metadata/generator` | `ssrMetadataGeneratorPlugin` | Generator integration |
| `@wc-toolkit/cem-ssr-metadata/ssr-manifest.schema.json` | JSON Schema | Editor validation and completion |

`reduceManifest(cemManifest)` converts a CEM object whose declarations already carry SSR metadata to the renderer's manifest format. `output` controls where a plugin writes the manifest; it defaults to `./ssr-manifest.json`, and `false` disables writing.

## Related guides

- [Manifest overview and setup](../../docs/manifest.md)
- [SSR rendering API](../ssr/README.md)
- [Detailed classification rules and limitations](../../docs/manifest-classification.md)
