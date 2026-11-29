// Stage profile for one scenario. Runs BENCH_PROCESSES fresh processes (see
// scripts/profile-child.mjs), pools the warm renders, and prints the median time per
// stage. Timings are only collected through renderProfiled, so plain render()
// measurements (scripts/bench.mjs) are not affected.
//
//   node scripts/profile.mjs lit-1
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const id = process.argv[2];
if (!id) throw new Error("usage: node scripts/profile.mjs <scenario-id>");
const processes = Number(process.env.BENCH_PROCESSES ?? 3);
const child = fileURLToPath(new URL("./profile-child.mjs", import.meta.url));

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * 0.5)];
};

const runs = [];
for (let p = 0; p < processes; p++) {
  const result = spawnSync(process.execPath, [child, id], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`profile child failed:\n${result.stderr}`);
  runs.push(JSON.parse(result.stdout));
}

const stageNames = new Set(runs.flatMap((r) => r.warm.flatMap((w) => Object.keys(w.stages ?? {}))));
const rows = [];
const pooled = runs.flatMap((r) => r.warm);
rows.push(["wall per render (renderProfiled)", median(pooled.map((w) => w.wallMs)), "-"]);
rows.push(["host: encode request", median(pooled.map((w) => w.host.encodeMs)), "-"]);
rows.push(["host: wasm call", median(pooled.map((w) => w.host.wasmMs)), "-"]);
rows.push(["host: decode response", median(pooled.map((w) => w.host.decodeMs)), "-"]);
for (const stage of [...stageNames].sort((a, b) => a.localeCompare(b))) {
  const values = pooled.map((w) => w.stages?.[stage]?.ms ?? 0);
  const counts = pooled.map((w) => w.stages?.[stage]?.count ?? 0);
  rows.push([stage, median(values), String(median(counts))]);
}

const out = {
  id,
  processes,
  compileMs: median(runs.map((r) => r.compile)),
  instantiateMs: median(runs.map((r) => r.instantiate)),
  coldWallMs: median(runs.map((r) => r.coldWallMs)),
  rows,
};
const f = (n) => (n < 10 ? n.toFixed(3) : n.toFixed(2));
console.log(`scenario ${id}: ${processes} processes, warm renders pooled`);
console.log(
  `wasm compile ${f(out.compileMs)} ms, instantiate ${f(out.instantiateMs)} ms, cold profiled render ${f(out.coldWallMs)} ms`,
);
console.log("| stage | median ms per render | count per render |");
console.log("| --- | ---: | ---: |");
for (const [stage, ms, count] of rows) console.log(`| ${stage} | ${typeof ms === "number" ? f(ms) : ms} | ${count} |`);
