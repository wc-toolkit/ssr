# Classifier pilot: Web Awesome

Two read-only probes over the 70 published Web Awesome components. Both bundle the library in memory with
esbuild, take SSR metadata from the cem-generator pipeline (with the Lit plugin), and use an `isServer` server
build (Lit's `isServer` flag true), as Lit's own SSR build does.

- `node scripts/experiments/classifier-pilot.mjs`: does each component render on the server? Reports
  `client-only` classifications, rendering failures, and whether a `client-only` component would render if forced
  to `full`.
- `node scripts/experiments/classifier-parity.mjs`: does the server's default render match Chrome's? Compares
  every component's shadow structure and CSS rules, with its default markup `<wa-x></wa-x>`.

## Results

| Probe                                                  | Result                                  |
| ------------------------------------------------------ | --------------------------------------- |
| Components classified `client-only`                    | 0 (5 before the guard fixes; see below) |
| Components that fail to render on the server           | 0                                       |
| Components whose shadow structure and CSS match Chrome | 35 of 70                                |

The 35 mismatches fall into these groups:

1. **Expected SSR markers.** Web Awesome sets `did-ssr` in its server build, and icons on the server use the
   default icon library (`library=default`) where the browser uses `library=system`. The icon library difference
   is real: the server does not load the system icon set.
2. **Generated ids.** `aria-labelledby` (and similar) point at random ids that differ on each render.
3. **Client-computed state.** Layout-dependent inline styles (slider, color picker, progress ring), an image
   hidden until it loads (`visibility`), and popup classes set after connection.
4. **Empty server output (real gap).** `wa-format-date`, `wa-relative-time`, `wa-known-date`, and `wa-time-input`
   render an empty shadow root on the server. The cause is date and time formatting: the shim's `Intl` covers only
   `NumberFormat`. `wa-option` is also empty; its cause is not yet known.
5. **Nested attributes lost (fixed, see below).** The close buttons in `wa-dialog`, `wa-drawer`, and `wa-page`
   lost the `appearance` their parent sets. Their remaining difference is group 1 only.

## Fixes made in this step

- **Classifier: guards.** Recognized `if (!isServer) { ... }`, a feature test for the API itself
  (`typeof ResizeObserver !== 'undefined'`), and an `isServer` early return. The `typeof` operand is not counted
  as a use. Without these, `wa-tab-group`, `wa-scroller`, `wa-split-panel`, and `wa-page` were wrongly
  `client-only`. Both analyzer ports and their tests are updated.
- **Shim: template clones.** Lit creates its template contents with `document.importNode`. linkedom's clone
  copies attributes without reporting them, so an observed attribute (`appearance` on `wa-button`) never reached
  the component's property. The shim now reports observed attributes on the imported tree, as a browser does.
  Covered by `tests/shim-compat.test.mjs`.
- **Shim: renderer teardown.** The engine removes its own elements after a render, which fired
  `disconnectedCallback`. A server render never disconnects anything in a browser, so that callback is now
  suppressed during the renderer's own cleanup.
- **Shim: load-time globals.** `EventTarget`, `crypto.getRandomValues` (Math.random; ids only), `setTimeout` and
  `setInterval` (callbacks never fire: the server snapshot is taken after microtasks), `clearTimeout` and
  `clearInterval`, `AbortController` and `AbortSignal` (unaborted), and `document.adoptedStyleSheets` (an empty
  array on the document instance; Lit's feature check still uses its `<style>` fallback).

## Still open

- The four empty-output components need `Intl` date and time formats, or a decision on how to represent them.
  Investigate `wa-option` separately.
- Normalize group 1 and group 2 in the parity probe (or document them as expected) so the match count reflects
  real differences.
