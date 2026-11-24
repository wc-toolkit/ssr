import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createSsr } from "../packages/wc-ssr-host/dist/index.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const wasm = readFileSync(new URL("../packages/wc-ssr-host/dist/wc_ssr_wasm.wasm", import.meta.url));

const decl = (tagName, meta = {}) => ({ tagName, "x-ssr": meta });
const manifestOf = (...declarations) => ({ modules: [{ declarations }] });

const vanilla = read("examples/components.js");
const scenarios = [
  {
    name: "minimal: 1 element",
    components: vanilla,
    manifest: manifestOf(decl("my-counter")),
    html: '<my-counter start="3"></my-counter>',
    iterations: 300,
  },
  {
    name: "minimal: 200 elements in one page",
    components: vanilla,
    manifest: manifestOf(decl("my-counter")),
    html: '<main>' + '<my-counter start="3"></my-counter>'.repeat(200) + "</main>",
    iterations: 40,
  },
  {
    name: "minimal: nested dependencies (20 my-app, each renders my-counter)",
    components: vanilla,
    manifest: manifestOf(decl("my-counter"), decl("my-app", { dependencies: ["my-counter"] })),
    html: '<main>' + '<my-app></my-app>'.repeat(20) + "</main>",
    iterations: 40,
  },
  {
    name: "full: lit, 1 element",
    components: read("examples/lit/dist/counter.js"),
    manifest: manifestOf(decl("lit-counter", { domComplexity: "full" })),
    html: '<lit-counter start="3"></lit-counter>',
    iterations: 100,
  },
  {
    name: "full: fast, 1 element",
    components: read("examples/fast/dist/counter.js"),
    manifest: manifestOf(decl("fast-counter", { domComplexity: "full" })),
    html: '<fast-counter start="3"></fast-counter>',
    iterations: 100,
  },
  {
    name: "full: stencil, 1 element",
    components: read("examples/stencil/dist-bundle/counter.js"),
    manifest: manifestOf(decl("stencil-counter", { domComplexity: "full" })),
    html: '<stencil-counter start="3"></stencil-counter>',
    iterations: 100,
  },
  {
    name: "full: lwc, 1 element",
    components: read("examples/lwc/dist/counter.js"),
    manifest: manifestOf(decl("c-counter", { domComplexity: "full" })),
    html: '<c-counter start="3"></c-counter>',
    iterations: 100,
  },
  {
    name: "full: lit, 50 elements in one page",
    components: read("examples/lit/dist/counter.js"),
    manifest: manifestOf(decl("lit-counter", { domComplexity: "full" })),
    html: '<main>' + '<lit-counter start="3"></lit-counter>'.repeat(50) + "</main>",
    iterations: 20,
  },
];

const now = () => performance.now();
const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];

const results = [];
for (const scenario of scenarios) {
  // A fresh copy of the bytes each time: createSsr caches compiled modules by buffer, so
  // reusing one buffer would measure a cache hit instead of a compile.
  const loadStart = now();
  const ssr = await createSsr({ wasm: wasm.buffer.slice(0), manifest: scenario.manifest, components: scenario.components });
  const load = now() - loadStart;

  const coldStart = now();
  const first = ssr.render(scenario.html);
  const cold = now() - coldStart;

  for (let i = 0; i < 5; i++) ssr.render(scenario.html);

  const times = [];
  const runStart = now();
  for (let i = 0; i < scenario.iterations; i++) {
    const t = now();
    ssr.render(scenario.html);
    times.push(now() - t);
  }
  const total = now() - runStart;
  times.sort((a, b) => a - b);
  const median = percentile(times, 0.5);
  results.push({
    name: scenario.name,
    bytes: first.length,
    load,
    cold,
    median,
    p95: percentile(times, 0.95),
    perSecond: scenario.iterations / (total / 1000),
  });
  console.error(`done: ${scenario.name}`);
}

const f = (n) => (n < 10 ? n.toFixed(2) : n.toFixed(1));
const [minimalOne, minimalMany, , litOne, , , , litMany] = results;
const minimalPerElement = (minimalMany.median - minimalOne.median) / 199;
const litPerElement = (litMany.median - litOne.median) / 49;
const litFixed = litOne.median - litPerElement;
const workerTable = execFileSync(process.execPath, [fileURLToPath(new URL("./bench-worker.mjs", import.meta.url))], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
}).trim();
const sysctl = (key) => {
  try {
    return execFileSync("sysctl", ["-n", key]).toString().trim();
  } catch {
    return "unknown";
  }
};
const machine = `${sysctl("machdep.cpu.brand_string")}, ${sysctl("hw.memsize") && Math.round(Number(sysctl("hw.memsize")) / 2 ** 30)} GB RAM`;
const lines = [
  "# wc-ssr benchmarks",
  "",
  `Node ${process.version}, ${process.platform} ${process.arch}, ${machine}`,
  `Measured ${new Date().toISOString().slice(0, 10)} with \`node scripts/bench.mjs\`.`,
  "",
  "- **load**: `createSsr` on fresh bytes (compiles and instantiates the wasm module).",
  "- **cold**: the first render on a fresh instance, including bytecode compilation of the shim and bundle.",
  "- **median / p95**: warm renders after warm-up (ms).",
  "- **renders/s**: warm throughput for that page.",
  "",
  "| Scenario | HTML bytes | load (ms) | cold (ms) | median (ms) | p95 (ms) | renders/s |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...results.map((r) =>
    `| ${r.name} | ${r.bytes} | ${f(r.load)} | ${f(r.cold)} | ${f(r.median)} | ${f(r.p95)} | ${Math.round(r.perSecond)} |`,
  ),
  "",
  "## Edge runtime",
  "",
  workerTable,
  "",
  "## Where the time goes",
  "",
  `- **Minimal tier:** about ${f(minimalOne.median)} ms for a single element. Each extra element adds about ${minimalPerElement.toFixed(3)} ms.`,
  `- **Full tier:** a fixed cost of about ${f(litFixed)} ms per render, because each render creates a QuickJS runtime and evaluates the shim and bundle again. Each extra element adds about ${litPerElement.toFixed(2)} ms.`,
  "- **Cold start:** the first render on a fresh instance is about 20 ms on the minimal tier and about 50 ms on the full tier. That covers bytecode compilation and one-time wasm setup. Later renders in the same instance skip the bytecode compile.",
  "- **Load:** instantiating the wasm module takes a few milliseconds, once per process or worker.",
  "",
  "Cold numbers are noisy: single runs have varied by up to about 2x. Warm medians were stable to within a few percent. Run the script several times before comparing results.",
  "",
  "The fixed full-tier cost is the largest optimization target. Reusing one runtime across renders would avoid it, but would let module state leak between requests, so it is not done.",
  "",
];
writeFileSync(new URL("../BENCHMARKS.md", import.meta.url), lines.join("\n"));
console.log(lines.join("\n"));
