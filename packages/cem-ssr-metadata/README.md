# @wc-toolkit/cem-ssr-metadata

Adds `x-ssr` metadata to each custom element in a Custom Elements Manifest. The [wc-ssr](../../README.md) renderer reads that metadata to choose how to render each component.

The package has two entry points, one for each manifest tool:

| Tool                                                                                     | Import                                   | TypeScript                               |
| ---------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------- |
| [Custom Elements Manifest Analyzer](https://github.com/open-wc/custom-elements-manifest) | `@wc-toolkit/cem-ssr-metadata`           | Uses the analyzer's own TypeScript (5.x) |
| [cem-generator](https://cem-generator.wc-toolkit.com/)                                   | `@wc-toolkit/cem-ssr-metadata/generator` | Uses the generator's TypeScript          |

Both entries apply the same classification rules. The generator entry also resolves base classes across files, so a component that extends a base class in another file is classified from its real base.

## Metadata

For every custom element class it sets:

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

## Custom Elements Manifest Analyzer

```js
// custom-elements-manifest.config.mjs
import ssrMetadata from "@wc-toolkit/cem-ssr-metadata";

export default {
  globs: ["src/**/*.{js,ts}"],
  outdir: ".",
  plugins: [ssrMetadata()],
};
```

Then run `cem analyze`. The output in `custom-elements.json` contains `x-ssr` on each element declaration.

## cem-generator

```js
import { generateCem } from "@wc-toolkit/cem-generator";
import { ssrMetadataPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

const manifest = generateCem({
  tsConfigPath: "tsconfig.json",
  plugins: [ssrMetadataPlugin()],
});
```

The generator entry needs cem-generator 1.x, which uses the TypeScript 7.1 compiler API and passes it to plugins as `context.typescript` and `context.checker`. The plugin takes its TypeScript API from those fields, so it doesn't depend on a specific TypeScript version. Earlier cem-generator versions are not compatible with this entry.

## How the values are chosen

- **framework**: `extends LitElement` → `lit`, `extends FASTElement` → `fast`, a `Component` decorator imported from `@stencil/core` → `stencil`, otherwise `vanilla`. The generator entry also follows base classes from other files.
- **domComplexity**: `needsAncestorStack` forces `full`. `client-only` if an unguarded `getContext`, `IntersectionObserver`, `ResizeObserver`, `localStorage`, `sessionStorage`, or `requestAnimationFrame` is used. A use is guarded when an enclosing `if`, ternary, or `&&` tests one of these, or when an earlier statement returns early on one of them:
  - `typeof window !== 'undefined'`
  - a feature test for the API itself, such as `typeof ResizeObserver !== 'undefined'`. The operand of `typeof` is not counted as a use.
  - Lit's `isServer` flag: `if (!isServer) { ... }`, or `if (isServer) return;` before the use.

  Otherwise `full` if imperative DOM APIs are used (`createElement`, `querySelector(All)`, `appendChild`, `insertBefore`, `closest`), or if the framework is `lit`, `fast`, or `stencil`. Otherwise `minimal`.

- **tag name for FAST and Stencil**: the analyzer reads `customElements.define()`. The plugin also reads `ClassName.define({ name: "tag-name", ... })` (FAST) and `@Component({ tag: "tag" })` (Stencil), and sets `tagName` on the declaration. The class must be exported, because the analyzer only documents exported classes that have no define call.
- **dependencies**: hyphenated tags in `html` tagged templates, in `document.createElement` string arguments, and in `innerHTML` assignments. Self-references are removed, and so are tags not defined in the manifest.
- **needsLightDomChildren**: standard DOM reads of the host's children, and any component that declares slots.

The rules live in [`src/rules.ts`](src/rules.ts), shared by both entries.

## Limits

- The analyzer entry sees one file at a time. A Lit component whose base class lives in another file is classified as `vanilla`. Use the generator entry for those.
- Only the constructor, `connectedCallback`, `willUpdate`, and `render` are scanned for DOM use, light DOM, and ancestor use.
- `styleUrl` is not read. `static styles` and `css` template arrays are read only when they have no `${}` substitutions.
- `needsAncestorStack` builds a real DOM ancestor chain for the component, so it also sets `domComplexity` to `full`. The chain stops at a shadow root, as in browsers. `@consume` context is flagged, but the context protocol is not implemented.
