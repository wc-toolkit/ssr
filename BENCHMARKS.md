# wc-ssr benchmarks

Node v24.17.0, darwin arm64, Apple M1 Pro, 32 GB RAM
Measured 2026-12-01 with `node scripts/bench.mjs` (label `rerun`).

Protocol: each scenario runs in 5 fresh Node processes. A process loads the wasm (**load**),
renders once (**cold**), warms up with 10 renders, then times the warm renders one by one.
- **cold**: median of the per-process first renders, with the min–max range in brackets.
- **median / p95**: warm renders pooled across all processes (ms).
- **renders/s**: 1000 / mean warm render time.
- **output sha256**: hash of the first render's HTML, so runs can be compared for identical output.

| Scenario | HTML bytes | load (ms) | cold (ms) [min–max] | median (ms) | p95 (ms) | renders/s | output sha256 (first 12) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| minimal: 1 element | 93 | 2.95 | 21.0 [20.4–21.9] | 0.24 | 0.43 | 3709 | `ca3b083d8ade` |
| minimal: 200 elements in one page | 18613 | 2.94 | 24.5 [24.0–25.3] | 1.90 | 2.22 | 519 | `3bbbb33bd024` |
| minimal: nested dependencies (20 my-app, each renders my-counter) | 3453 | 3.02 | 21.9 [21.8–22.6] | 0.73 | 1.17 | 1208 | `0529b88d3bc5` |
| full: lit, 1 element | 184 | 3.02 | 80.9 [80.8–81.5] | 9.47 | 10.4 | 104 | `63d444c7333c` |
| full: fast, 1 element | 111 | 3.08 | 93.1 [86.6–127.9] | 11.4 | 12.7 | 87 | `351c3640e7a8` |
| full: stencil, 1 element | 103 | 3.02 | 87.7 [87.3–96.8] | 10.5 | 11.8 | 93 | `e528a902fad7` |
| full: lwc, 1 element | 91 | 2.99 | 98.8 [98.4–100.3] | 13.0 | 13.5 | 76 | `fbf4eb6a838c` |
| full: lit, 50 elements in one page | 9213 | 3.03 | 93.6 [93.4–94.2] | 17.5 | 18.7 | 56 | `197a9874ac32` |

## Edge runtime

| Runtime | median request (ms) | p95 request (ms) | requests/s (serial) |
| --- | ---: | ---: | ---: |
| workerd (local, wrangler dev), page with 1 vanilla element and 1 card | 3.63 | 4.76 | 276 |
warm-up requests (first 20 median): 5.14 ms

## Where the time goes

- **Minimal tier:** about 0.24 ms for a single element. Each extra element adds about 0.008 ms.
- **Full tier (lit):** about 9.31 ms of fixed cost per render, plus about 0.16 ms per extra element (lit, 50 vs 1 element).
- **Cold start:** the first render in a new process includes bytecode compilation and one-time setup. See the cold column.
- **Load:** instantiating the wasm module, once per process or worker.

Stage breakdown (`node scripts/profile.mjs <scenario>`), before/after comparison, and limits: docs/performance-results.md.
