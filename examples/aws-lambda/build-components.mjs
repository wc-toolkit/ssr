import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

await mkdir(new URL("dist/", import.meta.url), { recursive: true });

await build({
  entryPoints: [fileURLToPath(new URL("../components.js", import.meta.url))],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: fileURLToPath(new URL("dist/components.js", import.meta.url)),
});
