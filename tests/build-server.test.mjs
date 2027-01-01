import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { buildServerComponents } from "../packages/ssr/dist/build.js";
import { createSsr } from "../packages/ssr/dist/index.js";
import { wasm } from "./helpers.mjs";

const execFileAsync = promisify(execFile);
const cli = new URL("../packages/ssr/dist/cli.js", import.meta.url).pathname;

const dir = mkdtempSync(join(tmpdir(), "wc-ssr-build-"));
const entry = join(dir, "entry.js");
writeFileSync(
  entry,
  `import { isServer } from "lit-html/is-server.js";
customElements.define("server-flag", class extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" }).innerHTML = isServer ? "<p>server</p>" : "<p>browser</p>";
  }
});`,
);

test("buildServerComponents with lit: the isServer alias takes the server branch when rendered", async () => {
  const outDir = join(dir, "lit");
  const result = await buildServerComponents({ entry, outDir, lit: true });
  const ssr = await createSsr({ wasm, artifact: readFileSync(result.artifact) });
  assert.match(ssr.render("<server-flag></server-flag>"), /<p>server<\/p>/);
  assert.ok(result.artifactBytes > 0);
});

test("buildServerComponents without lit leaves the alias out, so the bundle cannot resolve lit-html", async () => {
  await assert.rejects(buildServerComponents({ entry, outDir: join(dir, "plain") }), /lit-html/);
});

test("wc-ssr build enables the Lit server flag when there is no manifest", async () => {
  const outDir = join(dir, "cli-no-manifest");
  const { stdout } = await execFileAsync(process.execPath, [cli, "build", entry, "--out-dir", outDir], { cwd: dir });
  assert.match(stdout, /Lit server alias on/);
  const components = readFileSync(join(outDir, "ssr-components.js"), "utf8");
  const ssr = await createSsr({ wasm, components });
  assert.match(ssr.render("<server-flag></server-flag>"), /<p>server<\/p>/);
});

test("the wc-ssr build command writes the bundle and the artifact", async () => {
  const outDir = join(dir, "cli");
  const { stdout } = await execFileAsync(process.execPath, [cli, "build", entry, "--out-dir", outDir, "--lit"]);
  assert.match(stdout, /ssr-components\.wcssr/);
  const bundle = readFileSync(join(outDir, "ssr-components.js"), "utf8");
  assert.match(bundle, /customElements\.define/);
  assert.doesNotMatch(bundle, /lit-html\/is-server/);
});

test("the wc-ssr command prints usage for --help and fails without a command", async () => {
  const help = await execFileAsync(process.execPath, [cli, "--help"]);
  assert.match(help.stdout, /wc-ssr build <entry>/);
  await assert.rejects(execFileAsync(process.execPath, [cli]), (error) => error.code === 1);
});

test("the wc-ssr artifact command compiles a bundle that another tool wrote", async () => {
  const outDir = join(dir, "artifact");
  const bundle = join(dir, "prebuilt.js");
  writeFileSync(bundle, 'customElements.define("pre-built", class extends HTMLElement {});');
  const { stdout } = await execFileAsync(process.execPath, [cli, "artifact", bundle, "--out-dir", outDir]);
  assert.match(stdout, /ssr-components\.wcssr/);
  const ssr = await createSsr({ wasm, artifact: readFileSync(join(outDir, "ssr-components.wcssr")) });
  assert.match(ssr.render("<pre-built></pre-built>"), /<pre-built/);
});
