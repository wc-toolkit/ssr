import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../../", import.meta.url);
await mkdir(new URL("src/", import.meta.url), { recursive: true });

await build({
  entryPoints: [fileURLToPath(new URL("examples/ui-components/index.js", root))],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: fileURLToPath(new URL("src/components.txt", import.meta.url)),
});

await copyFile(
  fileURLToPath(new URL("packages/ssr/dist/ssr_wasm.wasm", root)),
  fileURLToPath(new URL("src/ssr_wasm.wasm", import.meta.url)),
);
