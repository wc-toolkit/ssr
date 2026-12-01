# @wc-toolkit/wc-ssr-comparison

A benchmark that compares wc-ssr with each framework's own server renderer: Lit (`@lit-labs/ssr`) and FAST (`@microsoft/fast-ssr`). It is not published, and you don't need it to use wc-ssr.

Use it to see the cost of the renderer on your own components, or to check how wc-ssr's output differs from a framework's own SSR.

## Run it

From the repository root, after `pnpm build`:

```sh
pnpm -C packages/ssr-comparison bench
```

It renders each fixture in a fresh process, one renderer at a time, and prints cold and warm timings.

## What it compares

- Same components on each side: a Lit counter, a FAST counter, and an imperative fixture that adds DOM in `connectedCallback`.
- Pages with one element, and with 50 elements.
- Each renderer's output size, cold start, median, p95, and renders per second.

[`COMPARISON.md`](COMPARISON.md) has the latest results and notes on what each renderer does.

## Reading the results

- Lit SSR, FAST SSR, Stencil, and FAST Build run with their own framework code, so they are faster. Their output also carries framework markers for their own hydration.
- wc-ssr runs each component's client code in a DOM, so it supports imperative DOM changes that the framework renderers can fail on. It emits no framework markers.
- The numbers depend on the machine and on the wasm build. Compare relative results within one run, and regenerate `COMPARISON.md` on the same machine.
