import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { createRenderer } from "../tests/host.mjs";

await build({
  entryPoints: ["examples/lit/counter.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "examples/lit/dist/counter.js",
  logLevel: "silent",
});

const bundle = await readFile("examples/lit/dist/counter.js", "utf8");
const manifestJson = JSON.stringify({
  modules: [{ declarations: [{ tagName: "lit-counter", "x-ssr": { domComplexity: "minimal" } }] }],
});
const render = await createRenderer();
try {
  const html = await render({
    rawHtml: '<lit-counter start="3"></lit-counter>',
    manifestJson,
    componentBundleJs: bundle,
    stateJson: "{}",
  });
  console.log("OK:", html);
} catch (err) {
  console.log("FAILED:", err.message);
}
