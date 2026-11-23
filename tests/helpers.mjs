import { readFileSync } from "node:fs";
import { createSsr } from "../packages/wc-ssr-host/dist/index.js";

export const wasm = readFileSync(new URL("../packages/wc-ssr-host/dist/wc_ssr_wasm.wasm", import.meta.url));

export const cem = (declarations) =>
  JSON.stringify({
    schemaVersion: "1.0.0",
    modules: [{ kind: "javascript-module", path: "components.js", declarations }],
  });

export const readExample = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

export function createTestSsr({ manifest, components }) {
  return createSsr({ wasm, manifest, components });
}
