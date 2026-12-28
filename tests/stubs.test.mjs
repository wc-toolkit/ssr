import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSsr } from "../packages/ssr/dist/index.js";
import { stubBundle, tierForManifest } from "../packages/ssr/dist/stubs.js";
import { runDoctor } from "../packages/ssr/dist/doctor.js";
import { buildServerComponents } from "../packages/ssr/dist/build.js";
import { wasm } from "./helpers.mjs";

const card = { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false };
const media = `customElements.define("media-card", class extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = "<p>" + (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") + "</p>";
  }
});`;

test("stubs a missing global the bundle uses, and reports one with no stub", async () => {
  const source = `${media}\nconst n = typeof Notification !== "undefined" ? new Notification("x") : null;\nnew Notification("y");`;
  const result = await stubBundle(source, "minimal");
  assert.deepEqual(result.stubbed, ["matchMedia"]);
  assert.deepEqual(result.uncovered, ["Notification"]);
  assert.match(result.source, /^if \(typeof matchMedia === "undefined"\) globalThis\.matchMedia = /);
});

test("the stubbed bundle renders on the minimal tier", async () => {
  const result = await stubBundle(media, "minimal");
  const ssr = await createSsr({ wasm, components: result.source, manifest: { "media-card": card }, onWarning: false });
  assert.match(ssr.render("<media-card></media-card>"), /<p>light<\/p>/);
});

test("the doctor no longer reports a global the bundle stubs itself", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wc-ssr-stub-"));
  const bundle = join(dir, "components.js");
  const manifest = join(dir, "ssr-manifest.json");
  writeFileSync(bundle, (await stubBundle(media, "minimal")).source);
  writeFileSync(manifest, JSON.stringify({ "media-card": card }));
  const findings = await runDoctor({ manifest, components: bundle });
  assert.equal(findings.filter((f) => f.level === "warn" && /matchMedia/.test(f.message)).length, 0);
});

test("buildServerComponents writes the stubbed bundle and reports what it stubbed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wc-ssr-build-stub-"));
  const entry = join(dir, "entry.js");
  writeFileSync(entry, media);
  const outDir = join(dir, "dist");
  const result = await buildServerComponents({ entry, outDir, manifest: join(dir, "missing.json") });
  assert.deepEqual(result.stubbed, ["matchMedia"]);
  assert.match(readFileSync(result.bundle, "utf8"), /globalThis\.matchMedia = /);
});

test("tierForManifest picks the full tier only when an element needs it", () => {
  assert.equal(tierForManifest({ a: card }), "minimal");
  assert.equal(tierForManifest({ a: { ...card, domComplexity: "full" } }), "full");
  assert.equal(tierForManifest(undefined), "minimal");
});

test("a stubbed component renders the same on the minimal and full tiers", async () => {
  const result = await stubBundle(media, "minimal");
  const manifest = (domComplexity) => ({ "media-card": { ...card, domComplexity } });
  const minimal = await createSsr({ wasm, components: result.source, manifest: manifest("minimal"), onWarning: false });
  const full = await createSsr({ wasm, components: result.source, manifest: manifest("full"), onWarning: false });
  assert.equal(minimal.render("<media-card>hi</media-card>"), full.render("<media-card>hi</media-card>"));
});
