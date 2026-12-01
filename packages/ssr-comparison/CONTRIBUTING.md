# Contributing to @wc-toolkit/wc-ssr-comparison

This package measures wc-ssr against Lit SSR, FAST SSR, Stencil's hydrate app, and FAST Build. Read the [package README](README.md) for what it measures and how to read the output.

## Layout

- `bench.mjs`: the entry point. Bundles each fixture, renders it with each renderer, and writes the results.
- `measure.mjs`: timing helpers (cold start, warm median, p95, throughput).
- `fast-native.mjs`, `fast-imperative.mjs`: the FAST SSR renderers and their fixtures.
- `stencil-native.mjs`: Stencil's hydrate app, from `examples/stencil/hydrate` (run `pnpm build:examples` first).
- `fast-build.mjs`: FAST Build, which compiles declarative templates and renders them with its native addon.
- `fixtures/`: `lit-counter.js`, `fast-counter.js`, `imperative.js`. These are the components every renderer renders.
- `COMPARISON.md`: the latest results and notes. Generated from a bench run. Edit the notes by hand, and update the numbers from a new run.

## Setup

Run `pnpm build` at the repository root first. The bench uses the built host (`@wc-toolkit/wc-ssr`) and the wasm module.

## Rules

- Each renderer must render the same fixture. If you add a fixture, add it for every renderer, or say in `COMPARISON.md` why a renderer cannot run it. Record errors as results, not as skipped rows. The imperative fixture shows FAST's failure that way.
- Measure each sample in a fresh process. Keep timings from one process comparable only within that process.
- Do not add a renderer that needs a patched framework. Use the framework's public package and version. FAST 2 is used because FAST SSR (v1 beta) needs `@microsoft/fast-element` 2.x.
- Keep the Lit and FAST packages in this package's `dependencies`, so the comparison pins the versions it measures.
- When you update `COMPARISON.md`, record the Node version, the machine, and the date, as the current file does.

## Checks

```sh
pnpm -C packages/ssr-comparison bench
```

The bench has no pass/fail threshold. Review the diff of `COMPARISON.md` and check that a change is explained by the code change, not by machine noise. Run it several times if the numbers move.
