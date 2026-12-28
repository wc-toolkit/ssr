# Real-library SSR pilot: Charm UX and Web Awesome

Run `node scripts/experiments/real-library-pilot.mjs` after `pnpm build`. It is a read-only probe:
it builds the existing component entry points **in memory** with esbuild, takes SSR metadata from
the cem-generator pipeline, renders each case with ssr, and compares the result with the same
markup built in a fresh Chrome page. Neither library is built, changed, or committed here.
Environment overrides: `CHARM_CORE`, `WEBAWESOME`, `CHROME_PATH`, plus the cem-generator path in the
script's imports. The probe exits nonzero on any mismatch.

## Results

| Case                                                       | Hosts compared     | Browser CSS rules | ssr CSS rules | Result |
| ---------------------------------------------------------- | ------------------ | ----------------: | ---------------: | ------ |
| Charm `ch-card`, defaults                                  | card               |                18 |               18 | match  |
| Charm `ch-card`, heading and subheading attributes         | card               |                18 |               18 | match  |
| Charm `ch-card` > `ch-button`                              | card, button       |                50 |               50 | match  |
| Charm `ch-card` > `ch-button` > `ch-icon`                  | card, button, icon |                65 |               65 | match  |
| Web Awesome `wa-card`, defaults                            | card               |                26 |               26 | match  |
| Web Awesome `wa-card`, appearance, header and footer slots | card               |                26 |               26 | match  |
| Web Awesome `wa-card` > `wa-button`                        | card, button       |                63 |               63 | match  |
| Web Awesome `wa-card` > `wa-button` > `wa-icon`            | card, button, icon |               114 |              114 | match  |

Comparison rules: for every shadow root on the page (in document order), element tags and attributes
(class values compared as token sets) and serialized CSS rules, in order. This is **not** full HTML, interaction, or visual parity.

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

3. **Missing browser APIs during a render.** Charm's button is form-associated and calls
   `attachInternals()`. Web Awesome reads `navigator.language` and uses `new Event(...)` when it loads. The
   shim also called linkedom's `dispatchEvent`, which writes read-only `Event` fields and threw from
   `firstUpdated`. The shim now (a) no-ops event dispatch on every element, since events are not delivered
   during SSR, (b) provides a stub `ElementInternals` with no-op validation and form methods, (c) exposes
   `Event` and `CustomEvent` globals, and (d) provides `navigator` with the en-US locale that the browser
   pilot runs in. `tests/shim-compat.test.mjs` covers these.

## Metadata: why the generator, not the analyzer

The metadata is produced by the cem-generator pipeline with `ssrMetadataGeneratorPlugin()`, which resolves
inheritance across files. For both cards it reports `framework: lit`, `domComplexity: full`. The
single-file analyzer plugin reports `vanilla` / `minimal` for the same classes, because their `LitElement`
base lives in another file. A minimal-tier Lit component fails to render, so analyzer output is not
safe for these libraries unless framework detection is improved.

## Still open

- Nested cases cover a button in a card, and an icon in that button (three levels), for each library. Event handling, state changes, and hydration are not
  covered. Events are not delivered in SSR, so listeners that matter to the output are out of scope.
- Dependency closure: Charm's class-based `static dependencies` and scoped `<scoped-*>` tags, and Web
  Awesome's JSDoc `@dependency` tags and side-effect imports, are not yet extracted. The checked-in
  Web Awesome manifest has no `wa-button` even though its source defines it, so a fresh, validated
  manifest is required before dependency closure is trusted.
- Components with `isServer` guards and Web Awesome's SSR-specific behavior (tab-group, markdown,
  carousel) are not covered.
- Until those pass, missing or uncertain metadata must keep the conservative full-bundle path.
