# wc-ssr benchmarks

Node v24.17.0, darwin arm64, Apple M1 Pro, 32 GB RAM
Measured 2026-11-24 with `node scripts/bench.mjs` (label `final-review`).

Protocol: each scenario runs in 5 fresh Node processes. A process loads the wasm (**load**),
renders once (**cold**), warms up with 10 renders, then times the warm renders one by one.

- **cold**: median of the per-process first renders, with the min–max range in brackets.
- **median / p95**: warm renders pooled across all processes (ms).
- **renders/s**: 1000 / mean warm render time.
- **output sha256**: hash of the first render's HTML, so runs can be compared for identical output.

| Scenario                                                          | HTML bytes | load (ms) | cold (ms) [min–max] | median (ms) | p95 (ms) | renders/s | output sha256 (first 12) |
| ----------------------------------------------------------------- | ---------: | --------: | ------------------: | ----------: | -------: | --------: | ------------------------ |
| minimal: 1 element                                                |         93 |      3.10 |    21.3 [20.8–21.7] |        0.25 |     0.43 |      3626 | `ca3b083d8ade`           |
| minimal: 200 elements in one page                                 |      18613 |      3.17 |    25.3 [25.1–27.0] |        1.95 |     2.29 |       502 | `3bbbb33bd024`           |
| minimal: nested dependencies (20 my-app, each renders my-counter) |       3453 |      3.15 |    22.7 [22.3–24.0] |        0.78 |     1.30 |      1127 | `0529b88d3bc5`           |
| full: lit, 1 element                                              |        184 |      3.16 |    86.4 [84.6–87.1] |        13.7 |     14.2 |        73 | `63d444c7333c`           |
| full: fast, 1 element                                             |        111 |      3.09 |    92.5 [91.7–92.8] |        15.5 |     16.1 |        64 | `351c3640e7a8`           |
| full: stencil, 1 element                                          |        103 |      3.07 |    93.3 [91.9–95.0] |        15.1 |     15.7 |        66 | `e528a902fad7`           |
| full: lwc, 1 element                                              |         91 |      3.04 | 105.4 [104.2–106.3] |        18.0 |     18.5 |        55 | `fbf4eb6a838c`           |
| full: lit, 50 elements in one page                                |       9213 |      3.11 |    95.8 [94.9–97.4] |        21.8 |     22.4 |        46 | `197a9874ac32`           |

## Edge runtime

| Runtime                                                               | median request (ms) | p95 request (ms) | requests/s (serial) |
| --------------------------------------------------------------------- | ------------------: | ---------------: | ------------------: |
| workerd (local, wrangler dev), page with 1 vanilla element and 1 card |                3.81 |             4.54 |                 262 |
| warm-up requests (first 20 median): 4.54 ms                           |

## Where the time goes

- **Minimal tier:** about 0.25 ms for a single element. Each extra element adds about 0.009 ms.
- **Full tier (lit):** about 13.6 ms of fixed cost per render, plus about 0.17 ms per extra element (lit, 50 vs 1 element).
- **Cold start:** the first render in a new process includes bytecode compilation and one-time setup. See the cold column.
- **Load:** instantiating the wasm module, once per process or worker.

Stage breakdown (`node scripts/profile.mjs <scenario>`), before/after comparison, and limits: docs/performance-results.md.
