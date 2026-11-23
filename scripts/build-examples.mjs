import { build } from "esbuild";

await build({
  entryPoints: ["examples/lit/counter.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "examples/lit/dist/counter.js",
});
