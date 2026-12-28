import { resolve } from "node:path";
import { defineConfig } from "vite";
import { wcSsrVitePlugin } from "@wc-toolkit/ssr/vite";

export default defineConfig({
  plugins: [wcSsrVitePlugin()],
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
