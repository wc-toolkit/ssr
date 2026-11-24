# Performance plan

Goal: reduce warm full-tier render latency while preserving framework-agnostic
behavior and per-request isolation. Current comparison: ~14–15 ms for one
Lit/FAST component versus ~0.01–0.03 ms for their native SSR renderers
(`packages/ssr-comparison/COMPARISON.md`). These renderers do different work;
do not claim parity without matching output and isolation guarantees.

## 1. Establish a reliable baseline

- Add opt-in timing for wasm module initialization, QuickJS runtime/context
  creation, bytecode load and execution (shim and bundle separately),
  per-element start/jobs/finish, HTML rewriting, and Rust–JS serialization.
  Leave production behavior unchanged when timing is off.
- Benchmark in separate clean processes, with a defined cold/warm protocol,
  the same fixtures, sample counts, and median/p95. Compare produced DOM and
  byte lengths; keep existing Lit/FAST native SSR results for context.
- Record machine, versions, methodology and variability. Tests must pass.

## 2. Low-risk optimizations

- Remove avoidable per-element `eval`/JSON round trips by calling persistent
  QuickJS functions through the rquickjs API, if profiling supports it.
- Avoid initializing QuickJS for pages with no eligible elements, if this can
  be decided without altering `lol_html` behavior.
- Measure and retain each change only if tests pass and the benchmark shows a
  repeatable improvement. Do not silently change the public API or SSR output.

## 3. Isolated runtime-reuse prototype (experimental)

- Prototype a bounded pool of initialized runtimes, explicitly **not** a
  shared context used concurrently. Establish an isolation test that mutates
  component module state on one request and proves a subsequent request sees
  clean initial state; include failure recovery and memory-growth checks.
- If safe reset cannot be demonstrated, do not ship the pool: document the
  result and evaluate an optional native-JS backend separately. Do not call
  QuickJS bytecode caching a heap snapshot.

## Exit criteria

- Report before/after cold, warm median/p95 and throughput on the same inputs;
  separately report incremental 50-element latency and workerd timing.
- Preserve behavior and the public API: rendered output, error behavior (including malformed or
  broken component bundles), and the `Ssr` interface, so hand-written `Ssr` implementations keep
  type-checking. Additions must be optional or on a new type (for example `ProfiledSsr`).
- Run `pnpm test`, the relevant narrow checks, and benchmark comparisons.
- No claim of parity with native Lit/FAST until measured on equivalent work.
- Keep all work in `wc-ssr`; no changes in sibling repositories.
