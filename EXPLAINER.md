# How ssr works

A guide to the design, the technologies, and the render pipeline. For usage, see the [README](README.md). For contributor details, see [docs/engine.md](docs/engine.md).

## The problem

Declarative Shadow DOM (DSD) lets a server send a component's shadow root as HTML, using `<template shadowrootmode="open">`. The browser attaches it before any JavaScript runs. To produce that markup, something has to execute the component's JavaScript, and that code expects a browser: `HTMLElement`, `attachShadow`, `customElements`, `requestAnimationFrame`, and so on. Node doesn't have those.

ssr runs the real component code in a sandbox that provides a browser-like environment, then extracts each shadow root's HTML. Components are not reimplemented on the server, which is why it works across frameworks.

## Technologies

| Layer | Technology | Role |
|---|---|---|
| Host API | TypeScript (`packages/ssr`) | Public API (`createSsr`, `render`), loads the wasm, talks to it |
| Renderer core | Rust (`crates/ssr-wasm`) | HTML rewriting, tier decisions, orchestration |
| JS engine | QuickJS (C) through `rquickjs` 0.14 | Runs the component code |
| Compilation target | WebAssembly, `wasm32-wasip1` | Makes the renderer portable: Node, Bun, Deno, Workers |
| WASI shim | `packages/ssr/src/wasi.ts` | The few OS calls the wasm needs: random bytes, a clock, stderr |
| HTML rewriter | `lol_html` 3 (Rust, from Cloudflare) | Streams HTML, finds custom element tags, splices in output |
| DOM shim | TypeScript (`packages/ssr-shim`), linkedom for the full tier | Browser globals and DOM APIs for the components |
| Component bundles | esbuild (IIFE) | Your components, bundled so they can run in QuickJS |
| Metadata | SSR manifest from `cem-ssr-metadata` | Per-component rendering hints |
| Packaging | pnpm monorepo, Vite+ (`vp pack`), `tsc` | Builds the shim, host, and examples |
| Verification | Node test runner, `puppeteer-core` with Chrome, `wrangler dev` (workerd) | Tests and browser checks |

Why QuickJS and not V8? V8 can't easily be compiled to wasm for a server runtime. QuickJS is a small, embeddable engine that builds to wasm, so the same renderer runs anywhere wasm does.

## The layers

```mermaid
flowchart TB
  app["Your server<br/>(Node, Bun, Deno, Workers, framework middleware)"]
  subgraph host["Host: TypeScript (packages/ssr)"]
    api["createSsr / render"]
    wasi["WASI shim<br/>random, clock, stderr"]
  end
  subgraph wasm["ssr_wasm.wasm (Rust, wasm32-wasip1)"]
    abi["abi.rs<br/>wc_alloc / wc_render / wc_free"]
    rw["rewrite.rs<br/>lol_html pass"]
    man["manifest.rs<br/>SSR metadata"]
    eng["engine.rs<br/>QuickJS runtime per render"]
  end
  subgraph js["Inside QuickJS"]
    shim["DOM shim<br/>minimal or full (linkedom)"]
    comp["Your component bundle<br/>(IIFE, customElements.define)"]
  end
  app --> api
  api -->|"JSON request"| abi
  abi --> rw
  rw --> man
  rw --> eng
  eng --> shim
  eng --> comp
  wasi -.-> wasm
  rw -->|"HTML with DSD templates"| api
```

**The host** (`packages/ssr/src/index.ts`) compiles the wasm once, creates an instance, and renders by writing a JSON request into wasm memory and reading back a JSON response. It doesn't know anything about components.

**The Rust core** (`crates/ssr-wasm/src/`) does the work:

- `lib.rs` is the entry point. It parses the manifest, decides the tier, creates an engine, and runs the rewrite pass.
- `rewrite.rs` uses `lol_html` to walk the page HTML. For each custom element that has a manifest entry (or any element, when there's no manifest), it asks the engine to render it and splices the result into the output.
- `engine.rs` creates a QuickJS runtime, loads the shim and the component bundle, and calls into the shim to render each element.
- `manifest.rs` reads the per-element metadata from the SSR manifest, which `cem-ssr-metadata` writes next to the Custom Elements Manifest.
- `light_dom.rs` rebuilds light DOM children from the token stream when a component needs them.
- `profile.rs` collects per-stage timings, used by `renderProfiled`.

**The DOM shim** (`packages/ssr-shim/src/`) is the browser that the components see. It's written in TypeScript, built with `vp pack`, and embedded into the wasm at compile time with `include_str!`. There are two versions:

- **Minimal** (`index.ts`): a small hand-written DOM with elements, attributes, shadow roots, and custom element lifecycle. It loads quickly: about 0.25 ms per render for one element.
- **Full** (`full.ts`): built on linkedom, which provides a real DOM tree, plus fixes for Lit, FAST, Stencil, and LWC. The fixes are listed in [docs/engine.md](docs/engine.md). Examples include a `TreeWalker` that honors `currentNode` and a microtask-based `requestAnimationFrame`. Full-tier renders cost about 9 to 13 ms per render, mostly loading the shim.

## The render pipeline

What happens when you call `ssr.render(pageHtml)`:

```mermaid
sequenceDiagram
  participant App as Your server
  participant Host as ssr host (TS)
  participant Wasm as wc_render (Rust)
  participant Lol as lol_html rewriter
  participant QJS as QuickJS + shim

  App->>Host: render(html, { state })
  Host->>Host: JSON.stringify request, encode to UTF-8
  Host->>Wasm: wc_alloc, write bytes, wc_render(ptr, len)
  Wasm->>Wasm: parse manifest, pick tier
  Wasm->>QJS: new runtime, load shim, load bundle
  Wasm->>Lol: rewrite pass over the page
  loop each custom element with a manifest entry
    Lol->>QJS: start(tag, attributes, props, ancestors, light DOM)
    QJS->>QJS: create element, attach shadow, connectedCallback
    QJS->>QJS: drain microtasks (Lit, FAST, Stencil update async)
    Lol->>QJS: finish(id) to serialize the shadow root
    QJS-->>Lol: shadow root HTML
    Lol->>Lol: splice in template, render dependencies (depth ≤ 15)
  end
  Wasm-->>Host: packed (ptr, len) of JSON { ok, html }
  Host->>Host: decode, free buffers
  Host-->>App: HTML with DSD templates
```

Key points:

1. **Each render gets a fresh QuickJS runtime.** Nothing from one render can leak into the next. `tests/performance.test.mjs` checks this, including after failed renders.
2. **Compiled bytecode is cached.** The shim and bundle are compiled to QuickJS bytecode the first time and cached in a thread-local map (`engine.rs`). The cache saves parsing, not evaluation, so module state still starts fresh.
3. **Rendering an element is two calls.** `start` creates the element, sets attributes and props, and runs `connectedCallback`. The engine then drains pending jobs, because Lit, FAST, and Stencil update in microtasks. Only after that does `finish` serialize the shadow root. Reading it too early gives partial output, which is why the split exists.
4. **Nesting is recursive.** If a component declares `dependencies`, its shadow fragment is rewritten again for nested custom elements, up to depth 15.

## Tier selection

The tier decides which shim runs. It's chosen per document, not per element.

```mermaid
flowchart TD
  start["Manifest parsed"] --> any{"Any rendered component<br/>domComplexity = full<br/>or needsAncestorStack?"}
  any -- yes --> full["Full tier for every component<br/>(linkedom shim, about 9–13 ms per render)"]
  any -- no --> min["Minimal tier for every component<br/>(hand-written shim, about 0.25 ms)"]
  client{"domComplexity = client-only?"} -.-> skip["Left untouched in the output"]
```

If the manifest is missing, every component the bundle defines uses the full DOM tier as a compatibility-first fallback. A generated manifest supplies per-element metadata and limits rendering to its listed tags. `cem-ssr-metadata` classifies each class from source: framework, light DOM and ancestor needs, and more. A class-level `@ssr <mode>` JSDoc tag overrides the detected tier. The rules live in `packages/cem-ssr-metadata/src/rules.ts`.

## Hydration is your decision

ssr guarantees the server output only. What the client bundle does with it depends on the page:

- **Keep** (the default): the server markup stays. FAST and LWC work well this way. Lit and Stencil re-render on connect and end up with duplicate content.
- **Replace**: `clearServerShadowRootsScript` empties each declarative shadow root before the client bundles run, so each component renders once.

The engine doesn't emit framework-specific hydration markers, so full hydration for Lit or Stencil isn't possible with it.

## Shipping the wasm

`pnpm build:wasm` builds the module in `target/`; `pnpm -C packages/ssr build` copies it into `packages/ssr/dist/`. That directory is git-ignored and included in the package tarball (`"files": ["dist"]`). The package's `prepack` script rebuilds the shim, wasm, and host before packing, so the tarball always contains a fresh module. Users get a precompiled module and never need a Rust toolchain. The `./wasm` export exposes the file for runtimes that need to load it explicitly, such as Workers.

## Why it's built this way

- **The real component code runs.** The renderer doesn't reimplement components, so there's no per-framework logic in the renderer. The only framework-specific work is generic DOM and custom-element fixes in the shim.
- **Wasm is the portability layer.** One artifact runs everywhere wasm does, so the same renderer works in Node, Bun, Deno, and Workers. The host has only a small WASI surface to implement.
- **Costs follow from the design.** A full-tier render pays for loading a DOM shim into a fresh runtime. Profiling shows most of a full-tier render (about 9 to 11 ms) goes to loading the shim. This is why the minimal tier exists.
- **Isolation over speed.** Reusing one runtime would be faster, but it leaks state between renders and after failures. That path was tried and rejected; see [docs/performance-results.md](docs/performance-results.md).

## Files to read first

| To understand | Start with |
|---|---|
| Public API and host protocol | `packages/ssr/src/index.ts` |
| How a render is orchestrated | `crates/ssr-wasm/src/lib.rs` |
| Per-element rendering rules | `crates/ssr-wasm/src/rewrite.rs` and [docs/engine.md](docs/engine.md) |
| QuickJS setup and the render call | `crates/ssr-wasm/src/engine.rs` |
| What the components see | `packages/ssr-shim/src/index.ts` (minimal), `full.ts` (full) |
| How components are classified | `packages/cem-ssr-metadata/src/rules.ts` |
| Measured performance | [BENCHMARKS.md](BENCHMARKS.md) and [docs/performance-results.md](docs/performance-results.md) |

Good exercises: run `node scripts/profile.mjs lit-1` and read the stage table against the diagrams above, then change a component in `examples/elements` and see what changes in the output.
