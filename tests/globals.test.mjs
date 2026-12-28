import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { availableGlobals, browserGlobalsReferenced } from "../packages/ssr/dist/globals.js";
import { runDoctor } from "../packages/ssr/dist/doctor.js";

test("finds browser globals a bundle uses, and skips feature tests, keys, strings, and comments", () => {
  const source = `const m = matchMedia("(x)");
if (typeof ResizeObserver !== "undefined") {}
window.IntersectionObserver;
const s = "Image"; // Image
const o = { CustomEvent: 1 };
new Node();
const local = 1; const Text = local;`;
  assert.deepEqual(browserGlobalsReferenced(source), ["IntersectionObserver", "Node", "matchMedia", "window"]);
});

test("the probe reports what each tier provides, from the shim itself", async () => {
  const minimal = await availableGlobals("minimal");
  const full = await availableGlobals("full");
  assert.ok(minimal.has("IntersectionObserver"));
  assert.ok(minimal.has("customElements"));
  assert.equal(minimal.has("document"), false);
  assert.ok(full.has("document"));
  assert.ok(full.has("CustomEvent"));
  assert.equal(full.has("matchMedia"), false);
});

test("the doctor warns about a browser global that the tier doesn't provide", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wc-ssr-globals-"));
  const bundle = join(dir, "components.js");
  const manifest = join(dir, "ssr-manifest.json");
  writeFileSync(bundle, 'customElements.define("media-card", class extends HTMLElement { connectedCallback() { matchMedia("(x)"); } });');
  writeFileSync(manifest, JSON.stringify({ "media-card": { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false } }));
  const findings = await runDoctor({ manifest, components: bundle });
  assert.ok(findings.some((f) => f.level === "warn" && /minimal tier does not provide: matchMedia/.test(f.message)));
});
