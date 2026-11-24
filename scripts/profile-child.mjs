// One profiling process for a scenario (see scripts/profile.mjs). Prints JSON to stdout:
// the wasm compile and instantiate times, the cold profile, and one profile per warm render.
import { readFileSync } from "node:fs";
import { createSsr } from "../packages/wc-ssr-host/dist/index.js";
import { scenarios } from "./bench-scenarios.mjs";

const WARMUP = 10;
const id = process.argv[2];
const scenario = scenarios().find((s) => s.id === id);
if (!scenario) throw new Error(`unknown scenario ${id}`);

const bytes = readFileSync(new URL("../packages/wc-ssr-host/dist/wc_ssr_wasm.wasm", import.meta.url));
const now = () => performance.now();

const compileStart = now();
const module = await WebAssembly.compile(bytes);
const compile = now() - compileStart;

const instantiateStart = now();
const ssr = await createSsr({ wasm: module, manifest: scenario.manifest, components: scenario.components });
const instantiate = now() - instantiateStart;

const coldWall = now();
const cold = ssr.renderProfiled(scenario.html);
const coldMs = now() - coldWall;

for (let i = 0; i < WARMUP; i++) ssr.renderProfiled(scenario.html);

const warm = [];
for (let i = 0; i < scenario.iterations; i++) {
  const t = now();
  const { profile } = ssr.renderProfiled(scenario.html);
  warm.push({ wallMs: now() - t, ...profile });
}

process.stdout.write(JSON.stringify({ id, compile, instantiate, coldWallMs: coldMs, cold: cold.profile, warm }));
