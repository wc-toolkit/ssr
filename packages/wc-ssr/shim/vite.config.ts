import { defineConfig } from "vite-plus";

const iife = {
  format: "iife",
  target: "es2020",
  banner: '"use strict";',
  outDir: "dist",
  clean: false,
  deps: { alwaysBundle: [/.*/] },
  outputOptions: { entryFileNames: "[name].js" },
} as const;

export default defineConfig({
  pack: [
    { ...iife, entry: { shim: "src/index.ts" } },
    { ...iife, entry: { full: "src/full.ts" }, minify: true },
  ],
});
