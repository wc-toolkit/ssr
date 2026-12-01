import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createSsr } from "@wc-toolkit/wc-ssr";
import { measure } from "./measure.mjs";

const root = new URL("../../", import.meta.url);
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

for (const name of ["lit-counter", "fast-counter", "imperative"]) {
  await build({
    entryPoints: [here(`fixtures/${name}.js`)],
    bundle: true,
    format: "iife",
    target: "es2020",
    outfile: here(`dist/${name}.js`),
    logLevel: "silent",
  });
}

const results = [];

// Lit's own SSR (@lit-labs/ssr), with its global DOM shim.
{
  await import("@lit-labs/ssr/lib/install-global-dom-shim.js");
  const { render } = await import("@lit-labs/ssr");
  const { collectResult } = await import("@lit-labs/ssr/lib/render-result.js");
  const { html } = await import("lit");
  await import("./fixtures/lit-counter.js");
  const one = () => collectResult(render(html`<lit-counter start="3"></lit-counter>`));
  const page = () =>
    collectResult(
      render(html`<main>${Array.from({ length: 50 }, () => html`<lit-counter start="3"></lit-counter>`)}</main>`),
    );
  results.push({ framework: "Lit (@lit-labs/ssr)", ...(await measure("1 element", 300, one)) });
  results.push({ framework: "Lit (@lit-labs/ssr)", ...(await measure("50 elements", 40, page)) });
}

// FAST's own SSR runs in its own process: its DOM shim conflicts with Lit's.
results.push(...JSON.parse(execFileSync(process.execPath, [here("fast-native.mjs")], { encoding: "utf8" })));

// Stencil's hydrate app and FAST Build each run in their own process. Stencil needs
// `pnpm build:examples` first (it writes examples/stencil/hydrate).
results.push(...JSON.parse(execFileSync(process.execPath, [here("stencil-native.mjs")], { encoding: "utf8" })));
results.push(...JSON.parse(execFileSync(process.execPath, [here("fast-build.mjs")], { encoding: "utf8" })));

// wc-ssr renders the same components.
const wasm = readFileSync(new URL("packages/wc-ssr/dist/wc_ssr_wasm.wasm", root));
const LIT_ONE = '<lit-counter start="3"></lit-counter>';
const FAST_ONE = '<fast-counter start="3"></fast-counter>';
for (const [framework, tag, one, page, components] of [
  ["wc-ssr (Lit component)", "lit-counter", LIT_ONE, `<main>${LIT_ONE.repeat(50)}</main>`, "lit-counter"],
  ["wc-ssr (FAST component)", "fast-counter", FAST_ONE, `<main>${FAST_ONE.repeat(50)}</main>`, "fast-counter"],
]) {
  const ssr = await createSsr({
    wasm: wasm.buffer.slice(0),
    manifest: { modules: [{ declarations: [{ tagName: tag, "x-ssr": { domComplexity: "full" } }] }] },
    components: readFileSync(here(`dist/${components}.js`), "utf8"),
  });
  results.push({ framework, ...(await measure("1 element", 200, async () => ssr.render(one))) });
  results.push({ framework, ...(await measure("50 elements", 30, async () => ssr.render(page))) });
}

// Fidelity: does imperative DOM work in connectedCallback reach the output?
const imperative = await createSsr({
  wasm: wasm.buffer.slice(0),
  manifest: { modules: [{ declarations: [{ tagName: "fast-imperative", "x-ssr": { domComplexity: "full" } }] }] },
  components: readFileSync(here("dist/imperative.js"), "utf8"),
});
const fidelity = {
  "wc-ssr": imperative.render("<fast-imperative></fast-imperative>"),
  "FAST SSR": execFileSync(process.execPath, [here("fast-imperative.mjs")], { encoding: "utf8" }).trim(),
};

const f = (n) => (n < 10 ? n.toFixed(2) : n.toFixed(1));
const lines = [
  "# SSR comparison: wc-ssr vs Lit SSR vs FAST SSR",
  "",
  `Node ${process.version}, ${process.platform} ${process.arch}. Measured ${new Date().toISOString().slice(0, 10)} with \`pnpm -C packages/ssr-comparison bench\`. Single process per renderer, serial renders.`,
  "",
  "Same components on each side: a Lit counter (`static styles`, one property) and a FAST counter (one `attr` property). Each page is one element, or 50 elements inside a `<main>`.",
  "",
  "| Renderer | Page | HTML bytes | cold (ms) | median (ms) | p95 (ms) | renders/s |",
  "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
  ...results.map(
    (r) =>
      `| ${r.framework} | ${r.label} | ${r.bytes} | ${f(r.cold)} | ${f(r.median)} | ${f(r.p95)} | ${Math.round(r.perSecond)} |`,
  ),
  "",
  "## Fidelity: imperative DOM work in `connectedCallback`",
  "",
  "The component's `connectedCallback` appends a `<span>` to its shadow root.",
  "",
  `- wc-ssr: \`${fidelity["wc-ssr"]}\``,
  `- FAST SSR: \`${fidelity["FAST SSR"]}\``,
  "- FAST Build: not applicable. It renders declarative templates, which have no component class, so there is no `connectedCallback` to run.",
  "- Stencil: not measured. Its fixture has no imperative DOM work.",
  "",
  "## Notes",
  "",
  "- **Lit SSR**, **FAST SSR**, **Stencil**, and **FAST Build** render with framework-specific code. Lit's output carries `lit-part` markers that its client hydration uses. FAST's output comes from the template alone. Stencil's output carries `s-id`, `c-id`, and `<!--t…-->` markers for its own hydration.",
  "- **FAST SSR is deprecated** upstream and points to `@microsoft/fast-build` and `@microsoft/webui`. It needs `@microsoft/fast-element` 2.x, so this comparison uses FAST 2 on both sides. The FAST Build row is the successor's own renderer.",
  "- **Stencil** renders through its hydrate app (`dist-hydrate-script`). Each render creates a DOM window, so the call is async.",
  "- **FAST Build** renders compiled declarative templates through a Rust native addon. It has no component class, so its row is a floor for template-only rendering, not a like-for-like component benchmark.",
  "- **wc-ssr** runs each component's own client code in a DOM, so imperative changes reach the output. It adds no framework-specific markers, so hydration uses the replace or keep modes in the main README.",
  "- Renders are serial, in one process per renderer. The native renderers run in plain JavaScript. wc-ssr runs inside a wasm QuickJS runtime and creates a fresh one per render.",
  "",
];
writeFileSync(here("COMPARISON.md"), lines.join("\n"));
console.log(lines.join("\n"));
