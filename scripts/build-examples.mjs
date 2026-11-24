import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";
import { rollup } from "rollup";
import lwc from "@lwc/rollup-plugin";

execFileSync(resolve("node_modules/.bin/stencil"), ["build"], { cwd: resolve("examples/stencil"), stdio: "inherit" });

await build({
  entryPoints: ["examples/lit/counter.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "examples/lit/dist/counter.js",
});

await build({
  entryPoints: ["examples/lit/styled.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "examples/lit/dist/styled.js",
});

await build({
  entryPoints: ["examples/fast/counter.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "examples/fast/dist/counter.js",
});

const lwcBundle = await rollup({
  input: "examples/lwc/entry.js",
  plugins: [lwc({ rootDir: "examples/lwc", disableSyntheticShadowSupport: true })],
});
await lwcBundle.write({ file: "examples/lwc/dist/counter.js", format: "iife", name: "lwcCounter" });
await lwcBundle.close();

await build({
  entryPoints: ["examples/stencil/entry.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "examples/stencil/dist-bundle/counter.js",
  logLevel: "warning",
});
