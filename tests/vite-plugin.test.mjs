import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { wcSsrVitePlugin } from "../packages/ssr/dist/vite.js";

const project = () => {
  const root = mkdtempSync(join(tmpdir(), "wc-ssr-vite-"));
  mkdirSync(join(root, "dist"));
  return root;
};

test("aliases Lit's is-server module to a server flag, and leaves other imports alone", () => {
  const plugin = wcSsrVitePlugin();
  const id = plugin.resolveId("lit-html/is-server.js");
  assert.ok(id);
  assert.equal(plugin.load(id), "export const isServer = true;");
  assert.equal(plugin.resolveId("lit/is-server.js") !== undefined, true);
  assert.equal(plugin.resolveId("lit-html"), undefined);
});

test("lit: false leaves the is-server import for the bundler to resolve", () => {
  assert.equal(wcSsrVitePlugin({ lit: false }).resolveId("lit-html/is-server.js"), undefined);
});

test("writes the artifact next to the bundle when the build writes one chunk", async () => {
  const root = project();
  const plugin = wcSsrVitePlugin();
  plugin.configResolved({ root, build: { outDir: "dist" } });
  writeFileSync(join(root, "dist/ssr-components.js"), 'customElements.define("plugin-card", class extends HTMLElement {});');
  await plugin.generateBundle({}, { "ssr-components.js": { type: "chunk", fileName: "ssr-components.js" } });
  await plugin.writeBundle();
  assert.ok(existsSync(join(root, "dist/ssr-components.wcssr")));
});

test("refuses a build that writes more than one chunk, since an artifact needs one bundle", async () => {
  const plugin = wcSsrVitePlugin();
  plugin.configResolved({ root: project(), build: { outDir: "dist" } });
  await assert.rejects(
    plugin.generateBundle({}, {
      "a.js": { type: "chunk", fileName: "a.js" },
      "b.js": { type: "chunk", fileName: "b.js" },
    }),
    /must be one chunk, but this build wrote 2/,
  );
});

test("artifact: false skips the artifact and the chunk check", async () => {
  const plugin = wcSsrVitePlugin({ artifact: false });
  plugin.configResolved({ root: project(), build: { outDir: "dist" } });
  await plugin.generateBundle({}, { "a.js": { type: "chunk", fileName: "a.js" }, "b.js": { type: "chunk", fileName: "b.js" } });
  await plugin.writeBundle();
});

test("stubs a missing browser global in the chunk, using the manifest's tier", async () => {
  const root = project();
  writeFileSync(join(root, "ssr-manifest.json"), JSON.stringify({ "media-card": { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false } }));
  const plugin = wcSsrVitePlugin({ artifact: false });
  plugin.configResolved({ root, build: { outDir: "dist" } });
  const chunk = { type: "chunk", fileName: "ssr-components.js", code: 'customElements.define("media-card", class extends HTMLElement { connectedCallback() { matchMedia("(x)"); } });' };
  await plugin.generateBundle({}, { "ssr-components.js": chunk });
  assert.match(chunk.code, /^if \(typeof matchMedia === "undefined"\) globalThis\.matchMedia = /);
});
