import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../../", import.meta.url);
await mkdir(new URL("src/", import.meta.url), { recursive: true });

await build({
  entryPoints: [fileURLToPath(new URL("examples/components.js", root))],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: fileURLToPath(new URL("src/components.txt", import.meta.url)),
});

await copyFile(
  fileURLToPath(new URL("packages/wc-ssr-host/dist/wc_ssr_wasm.wasm", root)),
  fileURLToPath(new URL("src/wc_ssr_wasm.wasm", import.meta.url)),
);
