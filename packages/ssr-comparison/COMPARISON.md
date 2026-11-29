# SSR comparison: wc-ssr vs Lit SSR vs FAST SSR

Node v24.17.0, darwin arm64. Measured 2026-11-24 with `pnpm -C packages/ssr-comparison bench`. Single process per renderer, serial renders.

Same components on each side: a Lit counter (`static styles`, one property) and a FAST counter (one `attr` property). Each page is one element, or 50 elements inside a `<main>`.

| Renderer                   | Page        | HTML bytes | cold (ms) | median (ms) | p95 (ms) | renders/s |
| -------------------------- | ----------- | ---------: | --------: | ----------: | -------: | --------: |
| Lit (@lit-labs/ssr)        | 1 element   |        293 |      3.26 |        0.01 |     0.02 |     84509 |
| Lit (@lit-labs/ssr)        | 50 elements |      14738 |      0.94 |        0.14 |     0.36 |      5577 |
| FAST (@microsoft/fast-ssr) | 1 element   |        116 |      0.11 |        0.03 |     0.05 |     28160 |
| FAST (@microsoft/fast-ssr) | 50 elements |       5813 |      0.95 |        0.54 |     1.44 |      1532 |
| wc-ssr (Lit component)     | 1 element   |        184 |      87.7 |        13.9 |     14.6 |        71 |
| wc-ssr (Lit component)     | 50 elements |       9213 |      24.9 |        24.1 |     24.7 |        41 |
| wc-ssr (FAST component)    | 1 element   |        104 |      48.8 |        15.4 |     15.9 |        65 |
| wc-ssr (FAST component)    | 50 elements |       5213 |      24.2 |        24.1 |     24.7 |        41 |

## Fidelity: imperative DOM work in `connectedCallback`

The component's `connectedCallback` appends a `<span>` to its shadow root.

- wc-ssr: `<fast-imperative><template shadowrootmode="open"><p>declared</p><span>added imperatively</span></template></fast-imperative>`
- FAST SSR: `error: this.shadowRoot.appendChild is not a function`

## Notes

- **Lit SSR** and **FAST SSR** render with framework-specific code. Lit's output carries `lit-part` markers that its client hydration uses. FAST's output comes from the template alone.
- **FAST SSR is deprecated** upstream and points to `@microsoft/fast-build` and `@microsoft/webui`. It needs `@microsoft/fast-element` 2.x, so this comparison uses FAST 2 on both sides.
- **wc-ssr** runs each component's own client code in a DOM, so imperative changes reach the output. It adds no framework-specific markers, so hydration uses the replace or keep modes in the main README.
- Renders are serial, in one process per renderer. The native renderers run in plain JavaScript. wc-ssr runs inside a wasm QuickJS runtime and creates a fresh one per render.
