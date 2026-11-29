// One benchmark process: runs a single scenario once, then prints a JSON measurement
// to stdout. The orchestrator (scripts/bench.mjs) starts a fresh process per sample so
// the cold render really is the first render of a new process.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createSsr } from "../packages/wc-ssr-host/dist/index.js";
import { scenarios } from "./bench-scenarios.mjs";

const WARMUP = 10;
const id = process.argv[2];
const scenario = scenarios().find((s) => s.id === id);
if (!scenario) throw new Error(`unknown scenario ${id}`);

const wasm = readFileSync(new URL("../packages/wc-ssr-host/dist/wc_ssr_wasm.wasm", import.meta.url));
const now = () => performance.now();

const loadStart = now();
const ssr = await createSsr({
  wasm: wasm.buffer.slice(0),
  manifest: scenario.manifest,
  components: scenario.components,
});
const load = now() - loadStart;

const coldStart = now();
const first = ssr.render(scenario.html);
const cold = now() - coldStart;

for (let i = 0; i < WARMUP; i++) ssr.render(scenario.html);

const warm = [];
for (let i = 0; i < scenario.iterations; i++) {
  const t = now();
  ssr.render(scenario.html);
  warm.push(now() - t);
}

process.stdout.write(
  JSON.stringify({
    id,
    load,
    cold,
    warm,
    bytes: Buffer.byteLength(first),
    // Lit's hydration markers carry a random number per render (`lit$549388471$`), so the
    // hash normalises it. Every other byte of the output is hashed as is.
    sha256: createHash("sha256")
      .update(first.replace(/lit\$\d+\$/g, "lit$N$"))
      .digest("hex"),
  }),
);
