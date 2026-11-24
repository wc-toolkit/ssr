import ssrMetadata from "cem-plugin-ssr-metadata";

export default {
  globs: ["examples/components.js", "examples/lit/counter.js", "examples/fast/counter.js"],
  outdir: "examples/manifest",
  plugins: [ssrMetadata()],
};
