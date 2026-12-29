import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { wcSsrEsbuildPlugin } from "../packages/ssr/dist/build.js";
import { createSsr } from "../packages/ssr/dist/index.js";
import { wasm } from "./helpers.mjs";

const card = { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false };
const source = `import { isServer } from "lit-html/is-server.js";
customElements.define("esb-card", class extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    root.innerHTML = "<p>" + (isServer ? "server" : "browser") + " " + (dark ? "dark" : "light") + "</p>";
  }
});`;

const project = (manifest) => {
  const dir = mkdtempSync(join(tmpdir(), "wc-ssr-esbuild-"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/components.js"), source);
  if (manifest !== undefined) writeFileSync(join(dir, "ssr-manifest.json"), manifest);
  return dir;
};

test("bundles with the Lit alias and stubs, writes the artifact, and the artifact renders", async () => {
  const dir = project(JSON.stringify({ "esb-card": card }));
  const result = await build({
    entryPoints: ["src/components.js"],
    absWorkingDir: dir,
    bundle: true,
    format: "iife",
    outfile: "dist/ssr-components.js",
    plugins: [wcSsrEsbuildPlugin()],
  });
  assert.deepEqual(result.errors, []);
  const bundle = readFileSync(join(dir, "dist/ssr-components.js"), "utf8");
  assert.match(bundle, /globalThis\.matchMedia/);
  const ssr = await createSsr({ wasm, artifact: readFileSync(join(dir, "dist/ssr-components.wcssr")) });
  assert.match(ssr.render("<esb-card></esb-card>"), /<p>server light<\/p>/);
});

test("the doctor's warnings come back as esbuild warnings, and the build still succeeds", async () => {
  const dir = project(JSON.stringify({ "esb-card": card, "ghost-tag": card }));
  const result = await build({
    entryPoints: ["src/components.js"],
    absWorkingDir: dir,
    bundle: true,
    format: "iife",
    outfile: "dist/ssr-components.js",
    write: true,
    plugins: [wcSsrEsbuildPlugin()],
  });
  assert.ok(result.warnings.some((w) => /<ghost-tag> is in the manifest but the bundle does not define it/.test(w.text)));
  assert.ok(existsSync(join(dir, "dist/ssr-components.wcssr")));
});

test("a manifest that is not valid JSON fails the build", async () => {
  const dir = project("{not json");
  await assert.rejects(
    build({ entryPoints: ["src/components.js"], absWorkingDir: dir, bundle: true, format: "iife", outfile: "dist/ssr-components.js", plugins: [wcSsrEsbuildPlugin()] }),
    /manifest is not valid JSON/,
  );
});

test("a build without outfile fails with a message about one file", async () => {
  const dir = project(undefined);
  await assert.rejects(
    build({ entryPoints: ["src/components.js"], absWorkingDir: dir, bundle: true, format: "iife", outdir: "dist", plugins: [wcSsrEsbuildPlugin()] }),
    /must be one file/,
  );
});
