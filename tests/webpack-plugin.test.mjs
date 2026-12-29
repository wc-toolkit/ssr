import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { WcSsrWebpackPlugin } from "../packages/ssr/dist/webpack.js";

// webpack is a dependency of the example, not of the root workspace.
const webpack = createRequire(new URL("../examples/webpack-components/package.json", import.meta.url))("webpack");

function run(config) {
  return new Promise((resolve, reject) => {
    webpack(config, (error, stats) => (error ? reject(error) : resolve(stats)));
  });
}

const project = () => {
  const dir = mkdtempSync(join(tmpdir(), "wc-ssr-webpack-"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/index.js"), 'customElements.define("split-card", class extends HTMLElement {});');
  writeFileSync(join(dir, "src/lazy.js"), "export const later = 1;");
  return dir;
};

test("fails the build when it emits more than one JavaScript file", async () => {
  const context = project();
  const stats = await run({
    mode: "production",
    context,
    entry: "./src/index.js",
    output: { path: join(context, "dist"), filename: "ssr-components.js", library: { type: "var", name: "components" } },
    optimization: { splitChunks: false, runtimeChunk: false },
    plugins: [
      new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
      new WcSsrWebpackPlugin(),
    ],
  });
  assert.equal(stats.hasErrors(), false);
  writeFileSync(join(context, "src/index.js"), 'customElements.define("split-card", class extends HTMLElement {});\nimport("./lazy.js");');
  const split = await run({
    mode: "production",
    context,
    entry: "./src/index.js",
    output: { path: join(context, "dist2"), filename: "[name].js", chunkFilename: "[name].chunk.js", library: { type: "var", name: "components" } },
    plugins: [new WcSsrWebpackPlugin()],
  });
  assert.match(split.toString({ all: false, errors: true }), /must emit one JavaScript file, but it emitted 2/);
});

test("the plugin's lit option replaces Lit's is-server import, so the build resolves it", async () => {
  const context = project();
  writeFileSync(join(context, "src/index.js"), 'import { isServer } from "lit-html/is-server.js"; customElements.define("flag-card", class extends HTMLElement { get flag() { return isServer; } });');
  const stats = await run({
    mode: "production",
    context,
    entry: "./src/index.js",
    output: { path: join(context, "dist3"), filename: "ssr-components.js", library: { type: "var", name: "components" } },
    optimization: { splitChunks: false, runtimeChunk: false },
    plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }), new WcSsrWebpackPlugin()],
  });
  assert.equal(stats.hasErrors(), false, stats.toString({ all: false, errors: true }));
});

test("runs the doctor on the manifest and reports its findings as webpack warnings", async () => {
  const context = project();
  writeFileSync(join(context, "ssr-manifest.json"), JSON.stringify({ "ghost-tag": { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false } }));
  const stats = await run({
    mode: "production",
    context,
    entry: "./src/index.js",
    output: { path: join(context, "dist4"), filename: "ssr-components.js", library: { type: "var", name: "components" } },
    optimization: { splitChunks: false, runtimeChunk: false },
    plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }), new WcSsrWebpackPlugin()],
  });
  assert.equal(stats.hasErrors(), false);
  assert.match(stats.toString({ all: false, warnings: true }), /<ghost-tag> is in the manifest but the bundle does not define it/);
});

test("stubs a missing browser global in the emitted bundle, and the bundle renders", async () => {
  const context = project();
  writeFileSync(join(context, "src/index.js"), 'customElements.define("media-card", class extends HTMLElement { connectedCallback() { const root = this.shadowRoot ?? this.attachShadow({ mode: "open" }); root.innerHTML = "<p>" + (matchMedia("(x)").matches ? "dark" : "light") + "</p>"; } });');
  writeFileSync(join(context, "ssr-manifest.json"), JSON.stringify({ "media-card": { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false } }));
  const stats = await run({
    mode: "production",
    context,
    entry: "./src/index.js",
    output: { path: join(context, "dist5"), filename: "ssr-components.js", library: { type: "var", name: "components" } },
    optimization: { splitChunks: false, runtimeChunk: false },
    plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }), new WcSsrWebpackPlugin()],
  });
  assert.equal(stats.hasErrors(), false, stats.toString({ all: false, errors: true }));
  const { readFileSync } = await import("node:fs");
  const components = readFileSync(join(context, "dist5/ssr-components.js"), "utf8");
  assert.match(components, /globalThis\.matchMedia/);
  const { createSsr } = await import("../packages/ssr/dist/index.js");
  const { wasm } = await import("./helpers.mjs");
  const ssr = await createSsr({ wasm, components, manifest: { "media-card": { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false } }, onWarning: false });
  assert.match(ssr.render("<media-card></media-card>"), /<p>light<\/p>/);
});
