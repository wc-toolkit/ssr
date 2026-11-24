# Real-library SSR pilot: Charm UX and Web Awesome

The read-only integration probe is
`node scripts/experiments/real-library-pilot.mjs` (after `pnpm build`).
It uses `CHARM_CORE`, `WEBAWESOME`, and `CHROME_PATH` to override the
local checkout and Chrome paths. It bundles existing library entry points
**in memory** with esbuild, loads them into both wc-ssr and a fresh Chrome
page, and compares the resulting Declarative Shadow DOM structure and
parseable CSS rule counts. It exits nonzero when a parity check fails.
Neither library is built, changed, or committed here.

| Library / pilot | Bundle bytes | DSD element structure | Browser CSS rules | wc-ssr CSS rules | Result |
| --- | ---: | --- | ---: | ---: | --- |
| Charm UX `<ch-card>` | 115,855 | Same elements | 18 | 18 (same serialized rules, in order) | **Match** |
| Web Awesome `<wa-card>` | 44,911 | Same elements | 26 | 26 (same serialized rules, in order) | **Match** |

**Fixed:** Lit computes a class's styles in `finalize()`, which browsers trigger when `customElements.define` reads `observedAttributes`. The registry never read it, so subclasses such as Web Awesome's `WaCard` emitted only their base styles. `custom-elements.ts` now reads it at define time. `tests/lit-styles.test.mjs` fails without that read and passes with it.

The check compares element tag sequences and the serialized CSS rules in order,
for these two default-attribute cards only. It is **not** full HTML, attribute,
slot, interaction, or visual parity. Do **not** call these libraries fully
supported or use this output as a production visual baseline.

## CEM and bundle implications

- Charm uses scoped registration from `components/card/index.js`, not direct
  `customElements.define`; importing the class alone does not register the tag.
  Its `<scoped-*>` markup is rewritten by `CharmElement.html`, and components
  declare class-based `static dependencies` that may register other components
  during construction. The runtime prefix/suffix can change tag names.
- Web Awesome's card has a source module but no matching built card file in
  this checkout; the probe bundles its TypeScript source. Its source contains
  JSDoc `@dependency` tags and side-effect component imports elsewhere. The
  checked-in CEM lacks `x-ssr` and even omits `wa-button` although that source
  component exists: validate a freshly generated manifest before relying on
  dependency closure.
- Some Web Awesome components use `isServer` guards, which our analyzer does
  not understand, and its `webawesome.ssr-loader` expects Lit's native SSR
  hydration markers. These are additional checks, **not** solved by this
  card-only pilot.

Next: extend the parity probe to components with attributes, slots, and nested
children, then try CEM-guided sub-bundles and dependency extraction. Missing or
dynamic metadata must keep the conservative full-bundle path.
