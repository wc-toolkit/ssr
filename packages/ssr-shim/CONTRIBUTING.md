# Contributing to @wc-toolkit/ssr-shim

The shim is the JavaScript that runs inside the renderer's QuickJS engine. It is bundled into IIFEs, embedded in the wasm module, and used during every server render. Read the [package README](README.md) for what it is for.

## Layout

- `src/index.ts`: the minimal tier. Built to `dist/shim.js`.
- `src/full.ts`: the full tier (linkedom plus fixes). Built minified to `dist/full.js`. It imports the modules below.
- `src/css-parse.ts`: replaces `cssomnom/parse` in the full build (see the alias in `vite.config.ts`). It parses a small CSSOM subset for top-level style rules and declarations without pulling in the full parser.
- `src/polyfills.ts`: globals that the engine lacks: `Intl.NumberFormat` stub, `EventTarget`, `crypto.getRandomValues`, timers, `AbortController`, `document.adoptedStyleSheets`.
- `src/custom-elements.ts`: lifecycle capture at `customElements.define`, `importNode` attribute reporting, and the renderer-teardown guard.
- `src/template-markup.ts`: rewrites Lit's `<?lit$…$>` markers into comments, and provides `adoptNode`.
- `src/tree-walker.ts`: a `TreeWalker` that honors `currentNode` assignments (Lit reuses one walker).
- `src/timers.ts`: `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`. They accept calls and never fire. Imported by both tiers.
- `src/observers.ts`: no-op `ResizeObserver` and `IntersectionObserver` stubs. Their callbacks never fire. Imported by both tiers.
- `src/storage.ts`: empty in-memory `localStorage` and `sessionStorage` stores, reset per render. Imported by both tiers.
- `src/raf.ts`: microtask-based `requestAnimationFrame` and `cancelAnimationFrame`. Imported by both tiers.
- `src/console.ts`: `console` that collects messages in memory.

Build with `pnpm -C packages/ssr-shim build` (`vp pack`, configured in `vite.config.ts`). It writes `dist/shim.js` and `dist/full.js` as IIFE bundles. Then run `pnpm build:wasm`, because the built shim is embedded in the module.

## Rules

- Keep the minimal tier small. Anything that a component only needs on the full tier goes in `full.ts`, not `index.ts`.
- Stub a browser API only when it is needed to load or run without affecting output. Stubs must not hide real differences from the browser. Examples in the repository: `crypto.getRandomValues` (ids only), `setTimeout` (never fires), `ResizeObserver` and `IntersectionObserver` (no callbacks), `localStorage`/`sessionStorage` (empty per render), `requestAnimationFrame` (microtask).
- Keep `ResizeObserver` and `IntersectionObserver` callback-free and storage empty per render. They are stubbed because observation results and browser storage are not available during SSR; components that depend on them for their initial markup should opt into `client-only` (or use the `@ssr client-only` JSDoc tag).
- Lit's `isServer` flag is `false` in the browser build. The renderer's component bundles must build with `isServer` set to `true` (see `scripts/experiments/classifier-pilot.mjs`).
- Keep the shim independent of any framework. Fixes must be generic DOM or custom-element behavior, not per-library code. If a framework needs a fix, explain in the commit which generic gap it stands for.
- Name a fix after the behavior it provides, and add a comment only when the reason is not visible in the code.

## Tests

- `tests/shim-compat.test.mjs`: regression tests for each shim behavior. When you add a global or fix a lifecycle path, add a test there first, and confirm it fails without the change.
- `tests/style-sheet.test.mjs`: the limited CSSOM supported by the full-tier stylesheet parser.
- `tests/lit-styles.test.mjs`, `tests/lit.test.mjs`, `tests/fast.test.mjs`, `tests/stencil.test.mjs`, `tests/lwc.test.mjs`: framework coverage through the shipped wasm.
- `tests/browser.test.mjs`: parity against Chrome.
- The classifier and parity probes in `scripts/experiments/` compare server output with Chrome for Web Awesome and Charm. Run them when a change could affect component output: `classifier-pilot.mjs` (renders and classification) and `classifier-parity.mjs` (structure and CSS against Chrome). They need the Web Awesome checkout and Chrome, and read the library without modifying it.

Run `pnpm test` before you open a change.

## Documentation

Shim behavior that affects users (a new global, a changed difference from browsers) belongs in the repository [README](../../README.md) under the full-tier workarounds, and in `docs/` for pilot results.
