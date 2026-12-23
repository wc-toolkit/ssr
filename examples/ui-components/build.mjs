import { mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const result = await build({
  entryPoints: ["index.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  write: false,
});

await mkdir("dist", { recursive: true });
await writeFile("dist/ssr-components.js", `export default ${JSON.stringify(result.outputFiles[0].text)};\n`);
