# Real-library SSR pilot: Charm UX and Web Awesome

Run `node scripts/experiments/real-library-pilot.mjs` after `pnpm build`. It is a read-only probe:
it builds the existing component entry points **in memory** with esbuild, takes SSR metadata from
the cem-generator pipeline, renders each case with wc-ssr, and compares the result with the same
markup built in a fresh Chrome page. Neither library is built, changed, or committed here.
Environment overrides: `CHARM_CORE`, `WEBAWESOME`, `CHROME_PATH`, plus the cem-generator path in the
script's imports. The probe exits nonzero on any mismatch.

## Results

| Library | Case | Structure | CSS rules | Result |
| --- | --- | --- | --- | --- |
| Charm `<ch-card>` | defaults | match | 18 | match |
| Charm `<ch-card>` | heading, subheading, media-position | match | 18 | match |
| Web Awesome `<wa-card>` | defaults | match | 26 | match |
| Web Awesome `<wa-card>` | appearance, `with-header`, `with-footer`, slotted header and footer | match | 26 | match |

Comparison rules: shadow element tags and attributes (class values compared as token sets) in order,
plus serialized CSS rules in order. This is **not** full HTML, interaction, or visual parity.

## What the pilot found and fixed

1. **Lost Lit styles on subclasses.** Lit computes `elementStyles` in `finalize()`, which browsers
   trigger when `customElements.define` reads `observedAttributes`. The registry never read it, so
   `WaCard` emitted only its base styles. Fixed in `custom-elements.ts`, with
   `tests/lit-styles.test.mjs` (fails without the fix).
2. **Missing light-DOM children for slot checks.** Both libraries' card templates read slotted
   children (through Charm's `hasDefaultSlot()` and Web Awesome's `HasSlotController`), so without the
   children the server hid the body. The flag now comes from
   the CEM's declared slots (`needsLightDomChildren` is set whenever a component declares a slot),
   not from library helper names, which are specific to each library. The source scan keeps only
   standard DOM reads of the host's children.

## Metadata: why the generator, not the analyzer

The metadata is produced by the cem-generator pipeline with `ssrMetadataPlugin()`, which resolves
inheritance across files. For both cards it reports `framework: lit`, `domComplexity: full`. The
single-file analyzer plugin reports `vanilla` / `minimal` for the same classes, because their `LitElement`
base lives in another file. A minimal-tier Lit component fails to render, so analyzer output is not
safe for these libraries unless framework detection is improved.

## Still open

- Only the default-attribute cards plus slotted header/footer cases are covered. No nested children,
  event handling, state changes, or hydration.
- Dependency closure: Charm's class-based `static dependencies` and scoped `<scoped-*>` tags, and Web
  Awesome's JSDoc `@dependency` tags and side-effect imports, are not yet extracted. The checked-in
  Web Awesome manifest has no `wa-button` even though its source defines it, so a fresh, validated
  manifest is required before dependency closure is trusted.
- Components with `isServer` guards and Web Awesome's SSR-specific behavior (tab-group, markdown,
  carousel) are not covered.
- Until those pass, missing or uncertain metadata must keep the conservative full-bundle path.
