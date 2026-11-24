import { build } from "esbuild";

const common = { bundle: true, format: "iife", target: "es2020" };

await build({ ...common, entryPoints: ["src/index.ts"], outfile: "dist/shim.js" });
await build({ ...common, entryPoints: ["src/full.ts"], outfile: "dist/full.js", minify: true });
