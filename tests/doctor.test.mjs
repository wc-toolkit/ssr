import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { runDoctor } from "../packages/ssr/dist/doctor.js";

const execFileAsync = promisify(execFile);
const cli = new URL("../packages/ssr/dist/cli.js", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "wc-ssr-doctor-"));

const components = `customElements.define("my-card", class extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: "open" }).innerHTML = "<p>card</p>"; }
});
customElements.define("my-extra", class extends HTMLElement {});`;
const write = (name, text) => {
  const path = join(dir, name);
  writeFileSync(path, text);
  return path;
};
const manifest = (entries) => write(`manifest-${Math.random().toString(36).slice(2)}.json`, JSON.stringify(entries));
const bundle = write("components.js", components);
const card = { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false };

const levels = (findings) => findings.map((finding) => finding.level);

test("reports a missing manifest as an error", async () => {
  const findings = await runDoctor({ manifest: join(dir, "missing.json"), components: bundle });
  assert.deepEqual(levels(findings), ["error"]);
  assert.match(findings[0].message, /manifest not found/);
});

test("warns about a manifest tag the bundle does not define", async () => {
  const findings = await runDoctor({ manifest: manifest({ "my-card": card, "my-ghost": card }), components: bundle });
  assert.ok(findings.some((f) => f.level === "warn" && /<my-ghost>.*does not define/.test(f.message)));
});

test("notes a bundle tag that is not in the manifest", async () => {
  const findings = await runDoctor({ manifest: manifest({ "my-card": card }), components: bundle });
  assert.ok(findings.some((f) => f.level === "info" && /<my-extra>.*renders on the client/.test(f.message)));
});

test("reports the full-tier cost when an element needs the full tier", async () => {
  const full = { ...card, domComplexity: "full" };
  const findings = await runDoctor({ manifest: manifest({ "my-card": full }), components: bundle });
  assert.ok(findings.some((f) => f.level === "info" && /need the full tier \(my-card\)/.test(f.message)));
});

test("renders a page and warns about a tag the manifest doesn't list", async () => {
  const page = write("page.html", "<my-card></my-card><my-extra></my-extra>");
  const findings = await runDoctor({ manifest: manifest({ "my-card": card }), components: bundle, html: page });
  assert.ok(findings.some((f) => f.level === "ok" && f.message === "the page renders"));
  assert.ok(findings.some((f) => f.level === "warn" && /<my-extra> is not in the manifest/.test(f.message)));
});

test("reports a page that does not render as an error", async () => {
  const broken = write("broken.js", "throw new Error('boom at load');");
  const findings = await runDoctor({ manifest: manifest({}), components: broken, html: write("p2.html", "<p>x</p>") });
  assert.ok(findings.some((f) => f.level === "error" && /does not render/.test(f.message)));
});

test("the doctor command exits 1 when the manifest is missing", async () => {
  await assert.rejects(
    execFileAsync(process.execPath, [cli, "doctor", "--manifest", join(dir, "nope.json"), "--components", bundle]),
    (error) => error.code === 1 && /manifest not found/.test(error.stdout),
  );
});

test("build detects Lit from the manifest and runs the doctor", async () => {
  const project = mkdtempSync(join(tmpdir(), "wc-ssr-lit-"));
  writeFileSync(join(project, "entry.js"), `import "lit-html/is-server.js"; customElements.define("lit-x", class extends HTMLElement {});`);
  writeFileSync(join(project, "ssr-manifest.json"), JSON.stringify({ "lit-x": { ...card, framework: "lit", domComplexity: "full" } }));
  const { stdout } = await execFileAsync(process.execPath, [cli, "build", "entry.js"], { cwd: project });
  assert.match(stdout, /Lit server alias on/);
  assert.match(stdout, /✓ manifest lists 1 element/);
});
