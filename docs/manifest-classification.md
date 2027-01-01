# SSR metadata classification rules

`@wc-toolkit/cem-ssr-metadata` derives an SSR manifest from Custom Elements Manifest (CEM) source metadata. The manifest tells the renderer which tags it may render and which runtime tier and DOM capabilities they need.

## `framework`

- `LitElement` subclasses are `lit`; `FASTElement` subclasses are `fast`.
- Classes with a Stencil `@Component` decorator are `stencil`.
- Other custom element classes are `vanilla`.
- The generator follows base classes across files. The analyzer only sees one file at a time.

## `domComplexity`

- `client-only` is used for unguarded `getContext` calls.
- `full` is used when an element needs ancestor access; imports Preact, Solid, Svelte, or Vue; uses imperative DOM APIs such as `createElement`, `querySelector`, `appendChild`, or `insertBefore`; or uses Lit, FAST, or Stencil.
- Other elements default to `minimal` in the generated manifest.

If no manifest is supplied to the renderer, it uses the full tier as a compatibility-first fallback instead. This makes the generated manifest an explicit optimization and allowlist.

`ResizeObserver`, `IntersectionObserver`, `localStorage`, `sessionStorage`, and `requestAnimationFrame` are stubbed by the renderer and do not make an element `client-only`.

Recognized guards include `typeof window !== "undefined"`, feature tests such as `typeof getContext !== "undefined"`, and Lit's `isServer` patterns (`if (!isServer) { ... }` or an early `if (isServer) return`). A `typeof` operand is a feature test, not an API use.

## Non-class element declarations

In files importing Preact, Solid, Svelte, or Vue, supported `customElements.define`, Preact `register`, and solid-element `customElement` calls produce `full` entries. A class declared in the same file follows the class rules. Dynamic tag names do not produce entries and trigger a warning.

The generator also assigns `full` to tagged declarations from non-JavaScript/TypeScript files, such as `.svelte` or `.vue`. It reads their dependencies from CEM metadata, not by parsing those source files.

For FAST and Stencil, the plugin can infer tag names from their `define` and decorator forms and add `tagName` to the CEM declaration.

## Dependencies and DOM access

- **`dependencies`**: hyphenated tags found in HTML tagged templates, string arguments to `document.createElement`, and `innerHTML` assignments. Self-references and tags not defined in the CEM are removed.
- **`needsLightDomChildren`**: set for standard reads of the host's children and for any component declaring slots.
- **`needsAncestorStack`**: set for reads such as `closest`, `parentElement`, `parentNode`, or `@consume`. It also requires the full tier.
- **`staticStyles`**: emitted only when styles are statically resolvable.

Inheritance is generator-only. A subclass inherits a base class's styles, client-only and ancestor needs, light DOM needs, and dependencies. Its own `static styles` replace inherited styles. The analyzer classifies the subclass from its own body.

## Manual override and limits

Use a class-level `@ssr client-only`, `@ssr full`, or `@ssr minimal` JSDoc tag to override the detected mode. In generator mode, subclasses inherit a base mode unless they declare their own tag.

Both entries scan only the constructor, `connectedCallback`, `willUpdate`, and `render` for DOM use, light DOM, and ancestor use. The analyzer does not follow base classes across files. `styleUrl` is not read; `static styles` and `css` template arrays are read only when they have no substitutions. The `@consume` marker is detected, but the renderer does not implement the context protocol.
