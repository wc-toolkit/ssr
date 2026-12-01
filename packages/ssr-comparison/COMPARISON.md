# SSR comparison: wc-ssr vs Lit SSR vs FAST SSR

Node v24.17.0, darwin arm64. Measured 2026-12-01 with `pnpm -C packages/ssr-comparison bench`. Single process per renderer, serial renders.

Same components on each side: a Lit counter (`static styles`, one property) and a FAST counter (one `attr` property). Each page is one element, or 50 elements inside a `<main>`.

| Renderer | Page | HTML bytes | cold (ms) | median (ms) | p95 (ms) | renders/s |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Lit (@lit-labs/ssr) | 1 element | 293 | 3.96 | 0.01 | 0.02 | 79012 |
| Lit (@lit-labs/ssr) | 50 elements | 14738 | 0.98 | 0.14 | 0.33 | 5277 |
| FAST (@microsoft/fast-ssr) | 1 element | 116 | 0.08 | 0.03 | 0.06 | 26169 |
| FAST (@microsoft/fast-ssr) | 50 elements | 5813 | 0.97 | 0.53 | 1.33 | 1566 |
| Stencil (hydrate app) | 1 element | 174 | 0.52 | 0.15 | 0.26 | 5727 |
| Stencil (hydrate app) | 50 elements | 8913 | 3.28 | 1.25 | 3.14 | 679 |
| FAST Build (@microsoft/fast-build) | 1 element | 110 | 0.02 | 0.00 | 0.00 | 329640 |
| FAST Build (@microsoft/fast-build) | 50 elements | 5513 | 0.03 | 0.01 | 0.02 | 52992 |
| wc-ssr (Lit component) | 1 element | 184 | 92.9 | 9.42 | 10.3 | 105 |
| wc-ssr (Lit component) | 50 elements | 9213 | 17.5 | 17.4 | 18.0 | 57 |
| wc-ssr (FAST component) | 1 element | 104 | 47.3 | 10.6 | 11.3 | 93 |
| wc-ssr (FAST component) | 50 elements | 5213 | 16.6 | 16.4 | 17.5 | 61 |

## Fidelity: imperative DOM work in `connectedCallback`

The component's `connectedCallback` appends a `<span>` to its shadow root.

- wc-ssr: `<fast-imperative><template shadowrootmode="open"><p>declared</p><span>added imperatively</span></template></fast-imperative>`
- FAST SSR: `error: this.shadowRoot.appendChild is not a function`
- FAST Build: not applicable. It renders declarative templates, which have no component class, so there is no `connectedCallback` to run.
- Stencil: not measured. Its fixture has no imperative DOM work.

## Notes

- **Lit SSR**, **FAST SSR**, **Stencil**, and **FAST Build** render with framework-specific code. Lit's output carries `lit-part` markers that its client hydration uses. FAST's output comes from the template alone. Stencil's output carries `s-id`, `c-id`, and `<!--t…-->` markers for its own hydration.
- **FAST SSR is deprecated** upstream and points to `@microsoft/fast-build` and `@microsoft/webui`. It needs `@microsoft/fast-element` 2.x, so this comparison uses FAST 2 on both sides. The FAST Build row is the successor's own renderer.
- **Stencil** renders through its hydrate app (`dist-hydrate-script`). Each render creates a DOM window, so the call is async.
- **FAST Build** renders compiled declarative templates through a Rust native addon. It has no component class, so its row is a floor for template-only rendering, not a like-for-like component benchmark.
- **wc-ssr** runs each component's own client code in a DOM, so imperative changes reach the output. It adds no framework-specific markers, so hydration uses the replace or keep modes in the main README.
- Renders are serial, in one process per renderer. The native renderers run in plain JavaScript. wc-ssr runs inside a wasm QuickJS runtime and creates a fresh one per render.
