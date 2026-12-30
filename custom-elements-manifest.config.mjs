import { fileURLToPath } from "node:url";
import { ssrMetadataAnalyzerPlugin } from "@wc-toolkit/cem-ssr-metadata";

export default {
  globs: [
    "examples/components.js",
    "examples/lit/counter.js",
    "examples/fast/counter.js",
    "examples/stencil/src/components/**/*.tsx",
  ],
  outdir: "examples/manifest",
  plugins: [
    ssrMetadataAnalyzerPlugin({
      output: fileURLToPath(new URL("examples/manifest/analyzer-ssr-manifest.json", import.meta.url)),
    }),
  ],
};
