import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const decl = (tagName, meta = {}) => ({ tagName, "x-ssr": meta });
const manifestOf = (...declarations) =>
  Object.fromEntries(declarations.map(({ tagName, "x-ssr": meta }) => [tagName, meta]));

// Scenarios are shared by the orchestrator (scripts/bench.mjs) and the per-process
// child (scripts/bench-child.mjs). `iterations` is the number of timed warm renders
// per process.
export function scenarios() {
  const vanilla = read("examples/components.js");
  return [
    {
      id: "minimal-1",
      name: "minimal: 1 element",
      components: vanilla,
      manifest: manifestOf(decl("my-counter")),
      html: '<my-counter start="3"></my-counter>',
      iterations: 300,
    },
    {
      id: "minimal-200",
      name: "minimal: 200 elements in one page",
      components: vanilla,
      manifest: manifestOf(decl("my-counter")),
      html: "<main>" + '<my-counter start="3"></my-counter>'.repeat(200) + "</main>",
      iterations: 40,
    },
    {
      id: "minimal-nested",
      name: "minimal: nested dependencies (20 my-app, each renders my-counter)",
      components: vanilla,
      manifest: manifestOf(decl("my-counter"), decl("my-app", { dependencies: ["my-counter"] })),
      html: "<main>" + "<my-app></my-app>".repeat(20) + "</main>",
      iterations: 40,
    },
    {
      id: "lit-1",
      name: "full: lit, 1 element",
      components: read("examples/lit/dist/counter.js"),
      manifest: manifestOf(decl("lit-counter", { domComplexity: "full" })),
      html: '<lit-counter start="3"></lit-counter>',
      iterations: 100,
    },
    {
      id: "fast-1",
      name: "full: fast, 1 element",
      components: read("examples/fast/dist/counter.js"),
      manifest: manifestOf(decl("fast-counter", { domComplexity: "full" })),
      html: '<fast-counter start="3"></fast-counter>',
      iterations: 100,
    },
    {
      id: "stencil-1",
      name: "full: stencil, 1 element",
      components: read("examples/stencil/dist-bundle/counter.js"),
      manifest: manifestOf(decl("stencil-counter", { domComplexity: "full" })),
      html: '<stencil-counter start="3"></stencil-counter>',
      iterations: 100,
    },
    {
      id: "lwc-1",
      name: "full: lwc, 1 element",
      components: read("examples/lwc/dist/counter.js"),
      manifest: manifestOf(decl("c-counter", { domComplexity: "full" })),
      html: '<c-counter start="3"></c-counter>',
      iterations: 100,
    },
    {
      id: "lit-50",
      name: "full: lit, 50 elements in one page",
      components: read("examples/lit/dist/counter.js"),
      manifest: manifestOf(decl("lit-counter", { domComplexity: "full" })),
      html: "<main>" + '<lit-counter start="3"></lit-counter>'.repeat(50) + "</main>",
      iterations: 20,
    },
  ];
}
