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
| Charm UX `<ch-card>` | 115,855 | Same elements | 18 | 7 | **Incomplete CSS** |
| Web Awesome `<wa-card>` | 44,911 | Same elements | 26 | 3 | **Incomplete CSS** |

The browser uses multiple `adoptedStyleSheets`; the current full shim emits
only one `<style>` for each pilot. Matching element tag sequences is a limited
structural check, **not** full HTML or visual parity. Both inputs parse into
open declarative shadow roots. Do **not** call these libraries fully supported
or use their current output as a production visual baseline.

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

Next: fix the generic full-tier stylesheet serialization, add parity tests
for CSS as well as shadow structure, and only then try CEM-guided sub-bundles
and dependency extraction with these libraries. Missing or dynamic metadata
must keep the conservative full-bundle path.
