# CEM-guided capability selection: prototype

Run `node scripts/experiments/cem-capability-selection.mjs` after `pnpm build`.
It uses known route tags and their CEM `dependencies` to choose a restricted
manifest and a separately built component bundle **before** evaluating JS.
It asserts the output for a vanilla counter matches the existing full-tier
render. This is an experiment, not a new public API.

On an Apple M1 Pro (Node 24, warm medians, 80 serial renders in one process;
range of two runs, not a statistically rigorous benchmark):

| Route                                                           |      Full tier |               Selected tier |
| --------------------------------------------------------------- | -------------: | --------------------------: |
| Vanilla counter, with an unused Lit declaration in the manifest | 13.45–13.93 ms |           0.24 ms (minimal) |
| Lit counter                                                     |              — | 13.69–14.47 ms (still full) |

The vanilla comparison uses the **same vanilla bundle** in both arms to isolate
the tier-selection cost. It does not measure a combined Lit+vanilla bundle.
Results vary by machine; this does not reduce the cost of a page that really
needs linkedom.

## Why this isn't automatically enabled

- The engine currently receives **one component bundle** and chooses the tier
  from **all manifest declarations**, not just tags present on the page.
- Libraries can access `document` while their bundle is evaluated. Loading an
  all-components bundle with a minimal or no-op `document` can fail before
  rendering, or silently take a wrong feature-detection path.
- CEM dependencies are static hints. A component can dynamically create a tag
  not declared in `dependencies`. Missing metadata must use the full tier, not
  leave a component unrendered or treat an unsafe API as a no-op.
- Today's behavior reports a broken bundle even on pages with no components.
  Silently skipping that bundle changes validation behavior.

## Production path to evaluate

1. Add **opt-in, separately built bundles** for known tag groups. Preserve the
   current all-in-one bundle behavior as the default.
2. Discover page tags with an HTML parser, then expand the dependency closure
   using CEM metadata. Validate unexpected custom tags and unknown dependencies
   before selecting a smaller tier.
3. Install capabilities **before** evaluating the selected bundle. A missing
   capability should fail visibly; a retry must use a fresh runtime with the
   full shim, since module evaluation may already have mutated global state.
4. Compare output, errors, cold starts, warm p95, and memory against the
   existing renderer across Vanilla, Lit, FAST, Stencil, and LWC. Only retain
   optimized paths with equivalent behavior.

Do not ship generic no-op DOM methods such as `querySelector` or `createElement`:
they can turn a clear incompatibility into incorrect SSR HTML. `ResizeObserver` and
`IntersectionObserver` are stubbed as no-ops because their callbacks only run after
layout or viewport observation, which SSR does not have. Storage is an empty
per-render in-memory store, and `requestAnimationFrame` runs callbacks as microtasks.
