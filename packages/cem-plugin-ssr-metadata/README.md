# cem-plugin-ssr-metadata

A [Custom Elements Manifest Analyzer](https://github.com/open-wc/custom-elements-manifest) plugin that adds `x-ssr` metadata to each custom element declaration, for [wc-ssr](../../README.md).

For every custom element class it sets:

```ts
interface SsrMetadata {
  framework: "lit" | "fast" | "stencil" | "vanilla";
  domComplexity: "minimal" | "full" | "client-only";
  dependencies: string[];          // hyphenated tags rendered inside this component
  needsLightDomChildren: boolean;  // reads this.children, childNodes, assignedElements, ...
  needsAncestorStack: boolean;     // reads this.closest, parentElement, parentNode, or @consume
  staticStyles?: string;           // static css, when statically resolvable
}
```

## Register the plugin

```js
// custom-elements-manifest.config.mjs
import ssrMetadata from "@wc-toolkit/cem-plugin-ssr-metadata";

export default {
  globs: ["src/**/*.{js,ts}"],
  outdir: ".",
  plugins: [ssrMetadata()],
};
```

Then run `cem analyze`. The output in `custom-elements.json` contains `x-ssr` on each element declaration, which the wc-ssr engine reads.

## How the values are chosen

- **framework**: `extends LitElement` → `lit`, `extends FASTElement` → `fast`, a `Component` decorator imported from `@stencil/core` → `stencil`, otherwise `vanilla`.
- **domComplexity**: `needsAncestorStack` forces `full`. `client-only` if an unguarded `getContext`, `IntersectionObserver`, `ResizeObserver`, `localStorage`, `sessionStorage`, or `requestAnimationFrame` is used. A use is guarded when an enclosing `if`, ternary, or `&&` tests one of these, or when an earlier statement returns early on one of them:
  - `typeof window !== 'undefined'`
  - a feature test for the API itself, such as `typeof ResizeObserver !== 'undefined'`. The operand of `typeof` is not counted as a use.
  - Lit's `isServer` flag: `if (!isServer) { ... }`, or `if (isServer) return;` before the use.

  Otherwise `full` if imperative DOM APIs are used (`createElement`, `querySelector(All)`, `appendChild`, `insertBefore`, `closest`), or if the framework is `lit`, `fast`, or `stencil`. Otherwise `minimal`.
- **tag name for FAST and Stencil**: the analyzer only reads `customElements.define()`. The plugin also reads `ClassName.define({ name: "tag" })` (FAST) and `@Component({ tag: "tag" })` (Stencil), and sets `tagName` on the declaration. The class must be exported, because the analyzer only documents exported classes that have no define call.
- **dependencies**: hyphenated tags in `html` tagged templates, in `document.createElement` string arguments, and in `innerHTML` assignments. Self-references are removed, and so are tags not defined in the manifest.

Rules for `domComplexity`, the lifecycle scope, and the `framework` override for Lit, FAST, and Stencil are described in [`src/analyze.ts`](src/analyze.ts).

## Limits

- Only the constructor, `connectedCallback`, `willUpdate`, and `render` are scanned for DOM use, light DOM, and ancestor use.
- `styleUrl` is not read. `static styles` and `css` template arrays are read only when they have no `${}` substitutions.
- `needsAncestorStack` builds a real DOM ancestor chain for the component, so it also sets `domComplexity` to `full`. The chain stops at a shadow root, as in browsers. `@consume` context is flagged, but the context protocol is not implemented.
