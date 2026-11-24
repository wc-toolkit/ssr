// Clean-process benchmark. For each scenario it starts BENCH_PROCESSES fresh Node
// processes (scripts/bench-child.mjs). Each process loads the wasm, renders once
// (cold), then times the warm renders. Warm samples are pooled across processes;
// cold values are reported per process. Raw results go to tmp/bench/<label>.json.
//
//   node scripts/bench.mjs                  # writes BENCHMARKS.md
//   BENCH_LABEL=baseline BENCH_PROCESSES=5 node scripts/bench.mjs
//   BENCH_SKIP_WORKER=1 node scripts/bench.mjs   # skip the workerd timing
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { scenarios } from "./bench-scenarios.mjs";

const processes = Number(process.env.BENCH_PROCESSES ?? 5);
const label = process.env.BENCH_LABEL ?? "latest";
const child = fileURLToPath(new URL("./bench-child.mjs", import.meta.url));

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
const sorted = (values) => [...values].sort((a, b) => a - b);
const median = (values) => percentile(sorted(values), 0.5);

function runChild(id) {
  const result = spawnSync(process.execPath, [child, id], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`bench child ${id} failed:\n${result.stderr}`);
  return JSON.parse(result.stdout);
}

const results = [];
for (const scenario of scenarios()) {
  const samples = [];
  for (let p = 0; p < processes; p++) samples.push(runChild(scenario.id));
  const warm = sorted(samples.flatMap((s) => s.warm));
  const hashes = new Set(samples.map((s) => s.sha256));
  if (hashes.size !== 1) throw new Error(`${scenario.id}: output differs between processes`);
  results.push({
    id: scenario.id,
    name: scenario.name,
    bytes: samples[0].bytes,
    sha256: samples[0].sha256,
    processes,
    load: median(samples.map((s) => s.load)),
    coldMedian: median(samples.map((s) => s.cold)),
    coldMin: Math.min(...samples.map((s) => s.cold)),
    coldMax: Math.max(...samples.map((s) => s.cold)),
    warmSamples: warm.length,
    median: percentile(warm, 0.5),
    p95: percentile(warm, 0.95),
    perSecond: 1000 / (warm.reduce((a, b) => a + b, 0) / warm.length),
  });
  console.error(`done: ${scenario.name}`);
}

const byId = Object.fromEntries(results.map((r) => [r.id, r]));
const perElementMinimal = (byId["minimal-200"].median - byId["minimal-1"].median) / 199;
const perElementLit = (byId["lit-50"].median - byId["lit-1"].median) / 49;
const litFixed = byId["lit-1"].median - perElementLit;

let workerTable = "Skipped (BENCH_SKIP_WORKER=1).";
if (!process.env.BENCH_SKIP_WORKER) {
  workerTable = execFileSync(process.execPath, [fileURLToPath(new URL("./bench-worker.mjs", import.meta.url))], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

const sysctl = (key) => {
  try {
    return execFileSync("sysctl", ["-n", key]).toString().trim();
  } catch {
    return "unknown";
  }
};
const memGb = Math.round(Number(sysctl("hw.memsize")) / 2 ** 30);
const machine = `${sysctl("machdep.cpu.brand_string")}, ${memGb} GB RAM`;
const f = (n) => (n < 10 ? n.toFixed(2) : n.toFixed(1));

mkdirSync(new URL("../tmp/bench/", import.meta.url), { recursive: true });
writeFileSync(
  new URL(`../tmp/bench/${label}.json`, import.meta.url),
  JSON.stringify({ label, node: process.version, machine, processes, results, workerTable }, null, 2),
);

const lines = [
  "# wc-ssr benchmarks",
  "",
  `Node ${process.version}, ${process.platform} ${process.arch}, ${machine}`,
  `Measured ${new Date().toISOString().slice(0, 10)} with \`node scripts/bench.mjs\` (label \`${label}\`).`,
  "",
  "Protocol: each scenario runs in " + processes + " fresh Node processes. A process loads the wasm (**load**),",
  "renders once (**cold**), warms up with 10 renders, then times the warm renders one by one.",
  "- **cold**: median of the per-process first renders, with the min–max range in brackets.",
  "- **median / p95**: warm renders pooled across all processes (ms).",
  "- **renders/s**: 1000 / mean warm render time.",
  "- **output sha256**: hash of the first render's HTML, so runs can be compared for identical output.",
  "",
  "| Scenario | HTML bytes | load (ms) | cold (ms) [min–max] | median (ms) | p95 (ms) | renders/s | output sha256 (first 12) |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
  ...results.map(
    (r) =>
      `| ${r.name} | ${r.bytes} | ${f(r.load)} | ${f(r.coldMedian)} [${f(r.coldMin)}–${f(r.coldMax)}] | ${f(r.median)} | ${f(r.p95)} | ${Math.round(r.perSecond)} | \`${r.sha256.slice(0, 12)}\` |`,
  ),
  "",
  "## Edge runtime",
  "",
  workerTable,
  "",
  "## Where the time goes",
  "",
  `- **Minimal tier:** about ${f(byId["minimal-1"].median)} ms for a single element. Each extra element adds about ${perElementMinimal.toFixed(3)} ms.`,
  `- **Full tier (lit):** about ${f(litFixed)} ms of fixed cost per render, plus about ${perElementLit.toFixed(2)} ms per extra element (lit, 50 vs 1 element).`,
  "- **Cold start:** the first render in a new process includes bytecode compilation and one-time setup. See the cold column.",
  "- **Load:** instantiating the wasm module, once per process or worker.",
  "",
  "Stage breakdown (`node scripts/profile.mjs <scenario>`), before/after comparison, and limits: docs/performance-results.md.",
  "",
];
const output = lines.join("\n");
writeFileSync(new URL("../BENCHMARKS.md", import.meta.url), output);
console.log(output);
