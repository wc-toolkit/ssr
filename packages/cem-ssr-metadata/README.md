# @wc-toolkit/cem-ssr-metadata

Writes an SSR manifest with rendering metadata for each custom element. The [ssr](../../README.md) renderer reads that manifest to choose how to render each component. The Custom Elements Manifest gets no SSR metadata.

The package has two entry points, one for each manifest tool:

| Tool                                                                                     | Import                                   | Named export                | TypeScript                               |
| ---------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------- | ---------------------------------------- |
| [CEM Generator](https://cem-generator.wc-toolkit.com/)                                   | `@wc-toolkit/cem-ssr-metadata/generator` | `ssrMetadataGeneratorPlugin` | Uses the generator's TypeScript          |
| [Custom Elements Manifest Analyzer](https://github.com/open-wc/custom-elements-manifest) | `@wc-toolkit/cem-ssr-metadata`           | `ssrMetadataAnalyzerPlugin` | Uses the analyzer's own TypeScript (5.x) |

Both entries apply the same classification rules. The generator entry also resolves base classes across files, so a component that extends a base class in another file is classified from its real base.

## cem-generator (recommended)

```js
// cem-generator.config.mjs
import { ssrMetadataGeneratorPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

export default {
  tsConfigPath: "tsconfig.json",
  plugins: [ssrMetadataGeneratorPlugin({ output: "dist/ssr-manifest.json" })],
};
```

Then run `cem generate`, which reads the config. The SSR manifest is written to `output` when the generator runs. The Custom Elements Manifest is unchanged. To generate from code instead, call `generateCem` with the same config object.

The generator entry needs cem-generator 1.x, which uses the TypeScript 7.1 compiler API and passes it to plugins as `context.typescript` and `context.checker`. The plugin takes its TypeScript API from those fields, so it doesn't depend on a specific TypeScript version. Earlier cem-generator versions are not compatible with this entry.

## Custom Elements Manifest Analyzer (fallback)

Use the analyzer only if your project already runs `cem analyze` and you can't switch to cem-generator. It reads one file at a time, so a base class in another file isn't followed. See [Limits](#limits).

```js
// custom-elements-manifest.config.mjs
import { ssrMetadataAnalyzerPlugin } from "@wc-toolkit/cem-ssr-metadata";

export default {
  globs: ["src/**/*.{js,ts}"],
  outdir: ".",
  plugins: [ssrMetadataAnalyzerPlugin({ output: "dist/ssr-manifest.json" })],
};
```

Then run `cem analyze`. The Custom Elements Manifest is written as usual, and the SSR manifest is written to `output`. The file is written in the analyzer's `packageLinkPhase`, once every tag is known.


## Metadata

For every custom element class it writes:

```ts
interface SsrMetadata {
  framework: "lit" | "fast" | "stencil" | "vanilla";
  domComplexity: "minimal" | "full" | "client-only";
  dependencies: string[]; // hyphenated tags rendered inside this component
  needsLightDomChildren: boolean; // reads this.children, childNodes, assignedElements, ...
  needsAncestorStack: boolean; // reads this.closest, parentElement, parentNode, or @consume
  staticStyles?: string; // static css, when statically resolvable
}
```

## SSR manifest

The plugin writes one JSON file, the SSR manifest. It is an object keyed by tag name, with one entry per custom element that has metadata, and nothing else:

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

The renderer renders only the elements a manifest lists, so an element without an entry is left for the client. Pass the file to `createSsr` as its `manifest`.

The schema for this file ships with the package, at `@wc-toolkit/cem-ssr-metadata/ssr-manifest.schema.json`. Point your editor at it for completion and validation. In VS Code, add it under `json.schemas` for `ssr-manifest.json`.

The option `output` sets where the file is written, relative to the working directory. The default is `./ssr-manifest.json`. Pass `false` to write no file.

`reduceManifest` converts a Custom Elements Manifest whose declarations already carry SSR metadata into the SSR manifest format, for example a hand-written manifest. It returns the object that `writeReducedManifest` writes:

```js
import { reduceManifest } from "@wc-toolkit/cem-ssr-metadata";

const ssrManifest = reduceManifest(JSON.parse(cemJson));
```

## How the values are chosen

- **framework**: `extends LitElement` → `lit`, `extends FASTElement` → `fast`, a `Component` decorator imported from `@stencil/core` → `stencil`, otherwise `vanilla`. The generator entry also follows base classes from other files.
- **domComplexity**: `needsAncestorStack` forces `full`. `client-only` if an unguarded `getContext` is used. `ResizeObserver` and `IntersectionObserver` are stubbed as no-ops, `localStorage` and `sessionStorage` are empty in-memory stores, and `requestAnimationFrame` runs callbacks as microtasks on both tiers, so those APIs are not `client-only`. A use is guarded when an enclosing `if`, ternary, or `&&` tests one of these, or when an earlier statement returns early on one of them:
  - `typeof window !== 'undefined'`
  - a feature test for the API itself, such as `typeof getContext !== 'undefined'`. The operand of `typeof` is not counted as a use.
  - Lit's `isServer` flag: `if (!isServer) { ... }`, or `if (isServer) return;` before the use.

  Otherwise `full` if the file imports Preact, Solid (`solid-js`, `solid-element`), Svelte, or Vue, or if imperative DOM APIs are used (`createElement`, `querySelector(All)`, `appendChild`, `insertBefore`, `closest`), or if the framework is `lit`, `fast`, or `stencil`. Otherwise `minimal`.

- **Elements defined without a class**: in a file that imports Preact, Solid (`solid-js`, `solid-element`), Svelte, or Vue, a `customElements.define("tag", value)` call, Preact's `register(Component, "tag")`, and solid-element's `customElement("tag", ...)` each get an entry with `domComplexity: "full"`. Their dependencies come from the whole file. A define whose second argument names a class in the same file is left to the class rules. A tag that isn't a string literal gets no entry, and the plugin prints a warning that names the file.
- **Declarations from other file types** (generator entry): a declaration with a tag from a file that isn't JavaScript or TypeScript, such as a `.svelte` or `.vue` file, gets `domComplexity: "full"`. Another cem-generator plugin, such as the Svelte plugin, declares these components with their tag and path, and their markup supplies the dependencies. This plugin doesn't read those sources.
- **tag name for FAST and Stencil**: the analyzer reads `customElements.define()`. The plugin also reads `ClassName.define({ name: "tag-name", ... })` (FAST) and `@Component({ tag: "tag" })` (Stencil), and sets `tagName` on the declaration in the Custom Elements Manifest. cem-generator 1.1.0 and later also reads the FAST form itself, so the plugin's reading only matters for earlier versions. The class must be exported, because the analyzer only documents exported classes that have no define call.
- **dependencies**: hyphenated tags in `html` tagged templates, in `document.createElement` string arguments, and in `innerHTML` assignments. Self-references are removed, and so are tags not defined in the manifest.
- **needsLightDomChildren**: standard DOM reads of the host's children, and any component that declares slots.

**Inheritance** (generator entry): a subclass takes its base class's `staticStyles`, client-only and ancestor needs, light DOM needs, and dependencies. Its own `static styles` replace the inherited ones. The base can be in another file. The analyzer entry doesn't do this yet, so a subclass there is classified from its own body alone.

### Manual mode

Add `@ssr client-only`, `@ssr full`, or `@ssr minimal` to the class JSDoc to override the detected `domComplexity`:

```js
/**
 * @ssr client-only
 */
class MyChart extends HTMLElement {}
```

Keep the mode as the first word; trailing text is ignored. Unknown values fall back to detection. With the generator entry, a subclass inherits a base class's mode unless it declares its own `@ssr` tag.

The rules live in [`src/rules.ts`](src/rules.ts), shared by both entries.

## Limits

- The analyzer entry sees one file at a time. A Lit component whose base class lives in another file is classified as `vanilla`, and it doesn't inherit the base's styles or complexity. Use the generator entry for those.
- Only the constructor, `connectedCallback`, `willUpdate`, and `render` are scanned for DOM use, light DOM, and ancestor use.
- A FAST `ClassName.define({ name })` call is read only when it is in the same file as the class. A define call in another file leaves the element without a tag, so it is not in the SSR manifest.
- `styleUrl` is not read. `static styles` and `css` template arrays are read only when they have no `${}` substitutions.
- `needsAncestorStack` builds a real DOM ancestor chain for the component, so it also sets `domComplexity` to `full`. The chain stops at a shadow root, as in browsers. `@consume` context is flagged, but the context protocol is not implemented.
