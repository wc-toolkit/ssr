import { createPreset } from "@wc-toolkit/ssr";
import manifest from "./ssr-manifest.json" with { type: "json" };

export function createEdgePreset({ components, wasm }) {
  return createPreset({ components, manifest, wasm });
}
