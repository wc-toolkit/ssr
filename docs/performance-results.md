# Performance results

Measured against the plan in [performance-plan.md](performance-plan.md). This records what changed, the
measurements behind it, and what did not change. [BENCHMARKS.md](../BENCHMARKS.md) is the generated table
from the latest run.

## Status

| Plan section               | Status                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Reliable baseline       | Done. Opt-in stage profile (`renderProfiled`), clean-process benchmark protocol, output hashes.                                                                                                      |
| 2. Low-risk optimizations  | Per-element eval/JSON removed. The "skip the runtime for pages with no eligible element" idea was tried and **removed**: it changed validation (see below). The per-render shim cost is not reduced. |
| 3. Runtime reuse prototype | Not shipped. The reuse experiment shows state leaks between renders and after failures.                                                                                                              |

Goals reached:

- Many-element pages on the minimal tier are about 4× faster (200 elements: 8.2 → 2.0 ms per render).
- Each extra full-tier element is about 25% cheaper (lit: 0.22 → 0.17 ms).
- Output and error behavior are unchanged from `HEAD` on every scenario and on the differential checks below.
- The public `Ssr` interface is unchanged. Hand-written `Ssr` implementations still type-check.

Goals not reached:

- **Single-element full-tier latency is unchanged** (lit: about 14 ms before and after). About 11 ms of that is
  loading the shim (bytecode read plus evaluating linkedom) on every render. Only a smaller shim or a reusable
  runtime would cut it, and the reuse route is unsafe.
- No parity claim with native Lit or FAST SSR. Those renderers do different work (see
  `packages/ssr-comparison/COMPARISON.md`).

## Environment

- Apple M1 Pro, 32 GB RAM, macOS (darwin arm64).
- Node v24.17.0. Bun 1.3.3 and Deno 2.9.8 were used only for `pnpm smoke:runtimes`.
- Rust 1.91.1 (`wasm32-wasip1`, release), `rquickjs` 0.14.0, `lol_html` 3.0.3, wasi-libc 34.
- Workerd timing: `wrangler dev --local` (wrangler 4) with `examples/worker`.

## Methodology

`node scripts/bench.mjs` runs every scenario in **fresh Node processes** (`scripts/bench-child.mjs`):

1. Read the wasm bytes and call `createSsr` (**load**).
2. The first render (**cold**). This is the first render of a new process, so it includes bytecode compilation
   and one-time setup. The old `BENCHMARKS.md` numbers came from processes that had already rendered other
   scenarios, which understated cold cost. Clean-process cold renders on the full tier are about 1.75× the old
   figures.
3. Ten warm-up renders, then the warm renders, each timed on its own (**median / p95**).

Each scenario runs in 5 processes. Warm samples are pooled across processes. Cold values are reported per
process as median and min–max. Each process also records a SHA-256 of its first output. Lit's hydration markers
carry a random number per render (`<!--?lit$549388471$-->`), so the hash normalises that number. Every other
byte is hashed as is.

Stage timings come from `node scripts/profile.mjs <scenario-id>`, which uses `renderProfiled` in fresh
processes. The profile is opt-in. Plain `render` does not collect it.

## Before and after

Same machine, same session, alternating runs. `HEAD` was rebuilt from `git archive HEAD` in a scratch
directory. Each build ran twice with 5 processes per scenario. The last column is the final run that wrote
`BENCHMARKS.md` (with workerd). Times are medians in ms. Raw data is in `tmp/bench/*.json`.

| Scenario                                   | HEAD (run 1 / run 2) | new (run 1 / run 2 / final) | HEAD p95    | new p95 (run 1 / run 2 / final) | HEAD cold     | new cold (run 1 / run 2 / final) |
| ------------------------------------------ | -------------------- | --------------------------- | ----------- | ------------------------------- | ------------- | -------------------------------- |
| minimal: 1 element                         | 0.30 / 0.30          | 0.26 / 0.25 / 0.25          | 0.53 / 0.51 | 0.44 / 0.44 / 0.43              | 21.8 / 21.8   | 24.1 / 21.8 / 21.3               |
| minimal: 200 elements in one page          | 8.21 / 8.11          | **2.06 / 1.97 / 1.95**      | 9.77 / 8.60 | 2.56 / 2.29 / 2.29              | 37.2 / 37.1   | 31.0 / 25.3 / 25.3               |
| minimal: nested dependencies (20 × my-app) | 2.11 / 2.09          | **0.79 / 0.76 / 0.78**      | 2.52 / 2.44 | 1.66 / 1.28 / 1.30              | 25.8 / 25.0   | 24.0 / 22.6 / 22.7               |
| full: lit, 1 element                       | 14.0 / 13.9          | 14.4 / 13.9 / 13.7          | 14.4 / 14.4 | 16.1 / 14.4 / 14.2              | 86.8 / 86.4   | 98.2 / 86.4 / 86.4               |
| full: fast, 1 element                      | 15.9 / 15.7          | 16.5 / 15.7 / 15.5          | 16.5 / 16.2 | 18.9 / 16.1 / 16.1              | 92.5 / 93.3   | 99.4 / 93.0 / 92.5               |
| full: stencil, 1 element                   | 15.4 / 15.4          | 15.9 / 15.3 / 15.1          | 15.8 / 15.8 | 17.9 / 16.0 / 15.7              | 94.1 / 94.0   | 100.4 / 94.6 / 93.3              |
| full: lwc, 1 element                       | 18.3 / 18.1          | 18.3 / 18.2 / 18.0          | 18.9 / 18.6 | 18.9 / 18.7 / 18.5              | 106.3 / 105.0 | 106.4 / 105.8 / 105.4            |
| full: lit, 50 elements in one page         | 24.6 / 24.3          | **22.1 / 22.1 / 21.8**      | 25.3 / 25.1 | 23.0 / 22.6 / 22.4              | 98.9 / 98.7   | 97.1 / 96.8 / 95.8               |

Notes on these numbers:

- Output hashes match `HEAD` for every scenario in every run.
- New run 1 was noisier on the full tier: Lit's cold render was 98 ms, against 86 ms on `HEAD` and in runs 2
  and final. I attribute this to run-to-run noise, not to a change, but it is one sample.
- Full-tier single-element medians are within noise of `HEAD`. The change does not reduce them.

Incremental cost per element, from the medians:

| Tier                            |     HEAD |      new |     Change |
| ------------------------------- | -------: | -------: | ---------: |
| minimal, `(200 − 1) elements`   | 0.040 ms | 0.009 ms | about −78% |
| full (lit), `(50 − 1) elements` | 0.216 ms | 0.165 ms | about −24% |

Full-tier fixed cost per render (lit 1-element median minus the per-element cost) is about 13.8 ms on `HEAD` and
13.7 ms on the new build.

### Workerd

`scripts/bench-worker.mjs`, 200 requests after 20 warm-up requests per run. These runs were made on the code
before the review changes. Those changes do not touch the worker's path: the worker page renders a component, so
it takes the same engine path as before.

| Build                            | Median request (ms) per run  | p95 (ms) range |
| -------------------------------- | ---------------------------- | -------------- |
| HEAD                             | 3.63, 3.58, 3.76, 3.91, 3.93 | 4.25–5.09      |
| new                              | 3.81, 3.70, 4.00, 3.76, 3.75 | 4.41–4.82      |
| new, final run (`BENCHMARKS.md`) | 3.81                         | 4.54           |

Run-to-run noise is about ±0.2 ms and the two builds overlap. Each request is dominated by wrangler/workerd
overhead, so no measurable workerd change is claimed.

## Stage profile

`scripts/profile.mjs` pools warm renders over 3 fresh processes. Times are medians per render, from the final
code. `count` is the number of calls per render. `rewrite.lol_html_pass` and `element.render_total` include
nested work, so they are inclusive.

### One Lit element (`lit-1`)

| Stage                                                                        | ms per render | Count |
| ---------------------------------------------------------------------------- | ------------: | ----: |
| wall per render (`renderProfiled`)                                           |         13.80 |       |
| `engine.load_shim` (bytecode read 2.21 + evaluation 9.24 of shim and bundle) |         11.22 |     1 |
| `engine.load_bundle`                                                         |     about 0.2 |     1 |
| `engine.context_create`                                                      |     about 0.1 |     1 |
| `render.rewrite_total` (lol_html pass, includes the element)                 |          0.36 |     1 |
| `element.start`                                                              |          0.11 |     1 |
| `element.drain_jobs` (Lit's microtasks)                                      |          0.17 |     1 |
| `host: wasm call`                                                            |    about 13.5 |       |

About 11 of 13.8 ms is loading the shim into a new runtime. Element work is about 0.3 ms.

### 200 minimal elements (`minimal-200`)

| Stage                                                                  | ms per render (before, `eval`-based) | ms per render (after) |
| ---------------------------------------------------------------------- | -----------------------------------: | --------------------: |
| `element.render_total`                                                 |                                 8.08 |                  1.66 |
| `element.eval_start` (before) / `element.start` (after)                |                                 4.09 |                  1.06 |
| `element.eval_finish` (before) / `element.finish` (after)              |                                 2.68 |                  0.22 |
| `element.read_start_reply` + `element.read_finish_reply` (before only) |                                 0.74 |                     0 |
| `element.build_start_script` (before) / `element.encode_args` (after)  |                                 0.17 |                  0.10 |
| `element.drain_jobs`                                                   |                                 0.04 |                  0.04 |
| wall per render                                                        |                                 8.95 |                  2.37 |

The "before" column came from the instrumented `eval`-based build, before the change. Each element then ran two
`eval`s, compiling a script each time, and parsed a JSON reply. Most of the per-element cost was that
machinery, not the component.

### 50 Lit elements (`lit-50`)

After the change: `element.start` 4.15 ms, `element.drain_jobs` 2.37 ms (Lit's updates), `element.finish`
1.26 ms, wall about 21.6 ms. The `start` and `finish` calls also run component work, so less of the gain is
overhead here than for the minimal tier.

## What changed

Shipped in `ssr`:

1. **Direct calls instead of eval (`crates/ssr-wasm/src/engine.rs`).** `start` and `finish` are called
   through rquickjs `Function::call` with JSON-string arguments. The shim parses them. Previously, each element
   built a script, evaluated it, evaluated a second script to read the reply, and parsed a JSON reply. Errors
   map to the same messages as before, including the `Error` and `TypeError` names for errors with an empty
   message (tested against `HEAD`).
2. **Opt-in profile (`crates/ssr-wasm/src/profile.rs`, `abi.rs`, `rewrite.rs`).** Stage times are recorded
   only when profiling is on. The `wc_render` request takes `profile: true`, and the response adds a `profile`
   object. Plain renders take the same path as before and send no profile.
3. **Monotonic clock (`packages/ssr/src/wasi.ts`).** The WASI monotonic clock uses `performance.now()`
   so sub-millisecond stage timings work. The wall clock is still `Date.now()`. The clock is read only when
   profiling.
4. **Host API (`packages/ssr/src/index.ts`).** `createSsr` returns `ProfiledSsr`, which extends `Ssr`
   and adds `renderProfiled`. See the next section.
5. **Size-focused release profile (`Cargo.toml`).** `opt-level = "s"`, LTO, one codegen unit, `panic = "abort"`,
   and stripped symbols. Gzipped wasm drops from 1,059,979 to 897,240 bytes, under Vercel Hobby's 1 MB limit.
   On Node, the median render goes from 0.59–0.61 ms to 0.64–0.67 ms (about 8% slower; p90 is unchanged).
   A fresh process's first render goes from 111–131 ms to 92–94 ms. Compile time is unchanged. Chosen for
   edge cold starts and the size limit.
6. **CSS parser reduction in the full tier (`packages/ssr-shim/src/css-parse.ts`).** linkedom's full
   `cssomnom` parser accounted for much of the bundle. Replacing it with an empty-sheet stub reduced the full-tier
   shim from 113,378 to 63,214 bytes gzipped, and the wasm from 897,240 to 777,465 bytes gzipped. The shim now
   includes a lightweight parser for top-level style rules and declarations; this adds about 1 KB gzipped over
   the empty-parser version. At-rules are omitted; the parser does not evaluate the cascade, computed styles, or layout.

Shim change: `start` takes JSON text for attributes, props and context (`packages/ssr-shim/src/index.ts` and
`full.ts`). The shim is embedded in the wasm, so the change ships with it. `start` is internal and not public
API.

### Tried and removed: skip the runtime when no element can match

The plan (section 2) suggested not starting QuickJS for pages with no eligible element. I implemented a
conservative precheck and then removed it. The precheck was correct for output, but it changed validation: a
component bundle that fails to compile was no longer reported on pages with no declared element. On `HEAD` it
fails every page. The change saved about 13 ms on those pages, but a broken build could then pass unnoticed.
Because the plan requires preserving behavior, the change was dropped. The build now runs the same validation
as `HEAD` for every page.

## Public API

- `Ssr` is unchanged. It has only `render(html, options?)`, as on `HEAD`.
- `ProfiledSsr extends Ssr` adds `renderProfiled(html, options?)` and returns `{ html, profile }`.
  `RenderProfile` describes `profile`.
- `createSsr` now returns `Promise<ProfiledSsr>`. Callers that type the result as `Ssr` still compile, and the
  object is a valid `Ssr`. A hand-written `Ssr` with only `render` also works with `renderResponse`.
- Compatibility is checked at compile time by `packages/ssr/test/api-compat.ts`, which runs in
  `pnpm typecheck` and therefore in `pnpm test`. It includes `@ts-expect-error` lines that fail if a plain `Ssr`
  gains `renderProfiled`. I confirmed this by temporarily adding the method to `Ssr`: the check reported 3
  errors.

## Behaviour changes

There are none for rendered output, error messages, or validation. Checked against a `HEAD` build (see Tests):

- Output for every page is byte-identical, except for Lit's random marker, which is normalised.
- Broken component bundles fail the same pages with the same message, for example
  `ssr-components.js failed to compile: ...`.
- Error messages for thrown component errors, including empty-message errors, are the same.
- Isolation is unchanged: each render still gets a fresh runtime.

The only other differences are the additive API above and the monotonic clock values in profiles.

## Runtime-reuse experiment (plan section 3)

`scripts/experiments/runtime-reuse.mjs` loads the shims into a Node `vm` context. The shims are the same
bundles the wasm embeds, and the JS heap follows the same rules as a QuickJS context. It checks whether one
initialised context can serve several renders:

| Check                                                             | Result (reused context)            | Fresh context                  |
| ----------------------------------------------------------------- | ---------------------------------- | ------------------------------ |
| Module state after two renders (component counts renders)         | `<p>1</p>`, then `<p>2</p>`        | `<p>1</p>`, then `<p>1</p>`    |
| After a failed render (component sets a module flag, then throws) | next render returns `poisoned`     | next render fails the same way |
| 200 starts that never reach `finish` (full tier)                  | `document.body` gains 200 children | not applicable                 |

So a reused context leaks state between requests, leaks state across failures, and grows with failed renders.
Each of those would need a reset that the engine does not have. Module state is created once when the bundle
runs, and `customElements.define` is one-shot, so the bundle cannot be re-run in place for less than the cost
of a fresh runtime. QuickJS offers no heap snapshot or reset. Bytecode caching (already in place) saves only the
parse step, not the evaluation, and is not a heap snapshot.

Decision: **do not ship a runtime pool.** The isolation guarantee depends on a fresh runtime per render. That is
pinned by tests in `tests/performance.test.mjs`: module state from one render does not reach the next, a failed
render leaves no state behind, and heap growth over 300 renders stays bounded. Any future pooling change has to
pass these tests.

A pool of pre-warmed runtimes, each used once and then discarded, would be isolated. It would only move the
~11 ms shim load off the request path when the host has idle time, which this work did not measure. It is not
built.

## Tests

At the time of this measurement, `pnpm test` ran **51 host tests** (37 existing, 11 in
`tests/performance.test.mjs`, 3 in `tests/api.test.mjs`), a compile-time API check
(`pnpm -C packages/ssr typecheck`), and **32 metadata plugin tests**. All passed.

- `tests/performance.test.mjs`: `renderProfiled` matches `render`; stage counts; plain `render` has no profile;
  a page with no eligible element is returned unchanged; a broken bundle fails every page with the compile
  error (regression test for the removed fast path); error messages, including empty-message errors; isolation
  after success and after failure; bounded heap growth.
- `tests/api.test.mjs`: `createSsr` exposes `render` and `renderProfiled`; a hand-written `Ssr` works with the
  middleware helpers; the real renderer works through `renderResponse`.
- `packages/ssr/test/api-compat.ts`: compile-time compatibility (`Ssr` unchanged; `ProfiledSsr` extends
  it).
- `cargo test -p ssr-wasm`: no Rust unit tests remain after removing the precheck. The command still
  builds the crate natively.
- `pnpm smoke:runtimes` passes on Node, Bun and Deno.
- Differential check against a `HEAD` build (final code): 11 cases (the 8 benchmark pages, a mixed component
  page, a page with no elements, and uppercase tags). All outputs were identical after normalising Lit's marker.
- Error comparison against `HEAD` (final code): empty-message errors (`Error`, `TypeError`), a thrown string, and
  a broken bundle on a page with no components and on a page with a component. Identical messages in all cases.

## Mixed pages: one full-tier element

The tier is chosen per document, so one element marked `full` moves every element on the page to the full
shim. The plugins mark every element in a file that imports Preact, Solid, Svelte, or Vue as `full`, so a page
with one of those elements pays the full-tier cost for all of it. Measured with `examples/elements/dist/vue.js`
(276 KB) and one vanilla `<my-card>`, Node, median of 100 renders after 20 warm-up renders:

| Scenario                                   | Median   | Notes                                          |
| ------------------------------------------ | -------- | ---------------------------------------------- |
| Vanilla page, vanilla-only bundle          | 0.25 ms  | baseline                                       |
| Mixed page, Vue element `minimal`          | 3.0 ms   | mostly evaluating the Vue bundle, not the shim |
| Mixed page, Vue element `full`             | 9.1 ms   | about 6 ms more than `minimal`: the full shim  |
| Vue element alone, `full`                  | 8.9 ms   |                                                |

The metadata cannot avoid this cost while the tier is per document. The `full` setting is what makes a Vue
element render at all on the server. Keep framework components on their own pages or fragments if the cost
matters. A per-element tier in the engine would remove it, but that is a change to `crates/ssr-wasm` and the host.

## Limits and what remains

- **The full-tier fixed cost is the largest remaining cost, and this work did not reduce it.** About 2.2 ms is
  bytecode deserialisation and about 9 ms is evaluating the shim (linkedom setup). Reducing it needs a smaller or
  lazier shim (a change to linkedom usage, which needs its own correctness work) or a runtime that survives
  between renders (blocked, see above). A native-JS backend was not evaluated.
- **No parity claim.** The native Lit and FAST renderers take about 0.01–0.03 ms and skip the DOM. This engine
  runs the real component code against a DOM shim.
- **Cold starts are slower than the old table suggested.** A fresh process's first render is 86–106 ms on the full
  tier. The earlier numbers were warm within a process.
- **One machine, one OS, Node only** for the in-process numbers. Bun and Deno are smoke-tested only. Workerd
  numbers are local `wrangler dev`, not a deployed edge.
- **Profile overhead is small.** For `lit-1`, `renderProfiled` wall time was 13.80 ms and plain `render` was
  13.9–14.4 ms across runs. Use profiling for diagnosis, not for throughput claims.
- **Lit's markers** are random per render, so output is not byte-stable across renders. The hash normalises
  them. This is existing behaviour and was not changed.
- **Not done:** the prewarm pool, a smaller shim, the native-JS backend, and the no-eligible-element skip (removed,
  see above).

## Reproduce

```sh
pnpm build                                   # shims, manifest, wasm, host, and examples
pnpm test                                    # typecheck, host tests, plugin tests
cargo test -p ssr-wasm                    # builds natively (no unit tests remain)
BENCH_LABEL=final BENCH_PROCESSES=5 node scripts/bench.mjs   # writes BENCHMARKS.md and tmp/bench/final.json
node scripts/profile.mjs lit-1               # stage breakdown, also: minimal-200, lit-50
node scripts/experiments/runtime-reuse.mjs   # reuse experiment (JSON on stdout)
```

To compare with `HEAD`, export it with `git archive HEAD | tar -x -C <dir>`, copy `node_modules` and the
built examples, run `pnpm build:shim && pnpm build:wasm && pnpm build:host` there, then run `scripts/bench.mjs`
with the same `BENCH_LABEL` and `BENCH_SKIP_WORKER=1` in both trees.
