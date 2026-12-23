import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../../", import.meta.url);
await mkdir(new URL("lib/", import.meta.url), { recursive: true });

const result = await build({
  entryPoints: [fileURLToPath(new URL("examples/components.js", root))],
  bundle: true,
  format: "iife",
  target: "es2020",
  write: false,
});

await writeFile(
  fileURLToPath(new URL("lib/components.js", import.meta.url)),
  `export default ${JSON.stringify(result.outputFiles[0].text)};\n`,
);

await copyFile(
  fileURLToPath(new URL("packages/ssr/dist/ssr_wasm.wasm", root)),
  fileURLToPath(new URL("lib/ssr_wasm.wasm", import.meta.url)),
);
