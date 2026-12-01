import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, rm, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildArtifact } from "../packages/wc-ssr/dist/build.js";
import { createSsr } from "../packages/wc-ssr/dist/index.js";
import { readExample, wasm } from "./helpers.mjs";

const manifest = { modules: [{ declarations: [{ tagName: "my-counter", "x-ssr": {} }] }] };
const page = '<my-counter start="3"></my-counter>';
const input = fileURLToPath(new URL("../examples/components.js", import.meta.url));
const output = fileURLToPath(new URL("../tmp/build-artifact/nested/components.wcssr", import.meta.url));

test("buildArtifact writes an artifact that renders the same as the source", async () => {
  await rm(output, { force: true });
  const size = await buildArtifact({ input, output });
  assert.equal((await stat(output)).size, size);
  assert.ok(size > 0);
  const artifact = new Uint8Array(await readFile(output));
  const fromArtifact = await createSsr({ wasm, manifest, artifact });
  const fromSource = await createSsr({ wasm, manifest, components: readExample("examples/components.js") });
  assert.equal(fromArtifact.render(page), fromSource.render(page));
});

test("buildArtifact reports a bundle that fails to compile", async () => {
  const bad = fileURLToPath(new URL("../tmp/build-artifact/bad.js", import.meta.url));
  await import("node:fs/promises").then((fs) => fs.writeFile(bad, "const = ;"));
  await assert.rejects(buildArtifact({ input: bad, output }), /failed to compile/);
});
