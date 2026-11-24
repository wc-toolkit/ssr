# wc-ssr benchmarks

Node v24.17.0, darwin arm64, Apple M1 Pro, 32 GB RAM
Measured 2026-11-24 with `node scripts/bench.mjs`.

- **load**: `createSsr` on fresh bytes (compiles and instantiates the wasm module).
- **cold**: the first render on a fresh instance, including bytecode compilation of the shim and bundle.
- **median / p95**: warm renders after warm-up (ms).
- **renders/s**: warm throughput for that page.

| Scenario | HTML bytes | load (ms) | cold (ms) | median (ms) | p95 (ms) | renders/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| minimal: 1 element | 93 | 3.17 | 22.6 | 0.30 | 0.55 | 2943 |
| minimal: 200 elements in one page | 18613 | 3.43 | 10.5 | 8.11 | 8.56 | 123 |
| minimal: nested dependencies (20 my-app, each renders my-counter) | 3453 | 3.08 | 2.74 | 1.81 | 1.94 | 547 |
| full: lit, 1 element | 184 | 2.94 | 49.3 | 13.8 | 14.2 | 72 |
| full: fast, 1 element | 111 | 2.80 | 48.6 | 15.5 | 16.0 | 64 |
| full: stencil, 1 element | 103 | 2.70 | 50.9 | 15.1 | 15.7 | 66 |
| full: lwc, 1 element | 91 | 2.79 | 59.7 | 18.0 | 18.3 | 55 |
| full: lit, 50 elements in one page | 9213 | 2.62 | 52.1 | 23.9 | 25.5 | 41 |

## Edge runtime

| Runtime | median request (ms) | p95 request (ms) | requests/s (serial) |
| --- | ---: | ---: | ---: |
| workerd (local, wrangler dev), page with 1 vanilla element and 1 card | 3.87 | 4.82 | 259 |
warm-up requests (first 20 median): 4.61 ms

## Where the time goes

- **Minimal tier:** about 0.30 ms for a single element. Each extra element adds about 0.039 ms.
- **Full tier:** a fixed cost of about 13.6 ms per render, because each render creates a QuickJS runtime and evaluates the shim and bundle again. Each extra element adds about 0.21 ms.
- **Cold start:** the first render on a fresh instance is about 20 ms on the minimal tier and about 50 ms on the full tier. That covers bytecode compilation and one-time wasm setup. Later renders in the same instance skip the bytecode compile.
- **Load:** instantiating the wasm module takes a few milliseconds, once per process or worker.

Cold numbers are noisy: single runs have varied by up to about 2x. Warm medians were stable to within a few percent. Run the script several times before comparing results.

The fixed full-tier cost is the largest optimization target. Reusing one runtime across renders would avoid it, but would let module state leak between requests, so it is not done.
