import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

const iife = {
  format: "iife",
  target: "es2020",
  banner: '"use strict";',
  outDir: "dist",
  clean: false,
  deps: { alwaysBundle: [/.*/] },
  outputOptions: { entryFileNames: "[name].js" },
  alias: { "cssomnom/parse": fileURLToPath(new URL("./src/css-parse.ts", import.meta.url)) },
} as const;

export default defineConfig({
  pack: [
    { ...iife, entry: { shim: "src/index.ts" } },
    { ...iife, entry: { full: "src/full.ts" }, minify: true },
  ],
});
