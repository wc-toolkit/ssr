import ssrMetadata from "@wc-toolkit/cem-plugin-ssr-metadata";

export default {
  globs: [
    "examples/components.js",
    "examples/lit/counter.js",
    "examples/fast/counter.js",
    "examples/stencil/src/components/**/*.tsx",
  ],
  outdir: "examples/manifest",
  plugins: [ssrMetadata()],
};
