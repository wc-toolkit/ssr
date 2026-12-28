import { resolve } from "node:path";
import { defineConfig } from "vite";

// Replaces Lit's is-server module with one that exports isServer = true, so guarded code takes the
// server branch. This is the Vite form of litServerPlugin from @wc-toolkit/ssr/build.
const litServer = {
  name: "wc-ssr-lit-server",
  enforce: "pre",
  resolveId(source) {
    if (/^(lit|lit-html|@lit\/[^/]+)\/is-server\.js$/.test(source)) return "\0wc-ssr-lit-server";
  },
  load(id) {
    if (id === "\0wc-ssr-lit-server") return "export const isServer = true;";
  },
};

export default defineConfig({
  plugins: [litServer],
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: resolve(import.meta.dirname, "wc/components.js"),
      name: "components",
      formats: ["iife"],
      fileName: () => "ssr-components.js",
    },
  },
});
