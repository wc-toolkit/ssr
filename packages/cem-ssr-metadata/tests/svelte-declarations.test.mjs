import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ssrMetadataGeneratorPlugin } from "../dist/generator.js";

test("a Svelte element declared by the CEM gets a full-tier entry with its markup's dependencies", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ssr-svelte-"));
  mkdirSync(path.join(dir, "src"));
  writeFileSync(path.join(dir, "src/counter.svelte"), "<my-child></my-child><p>count</p>");
  const previous = process.cwd();
  process.chdir(dir);
  try {
    const output = path.join(dir, "ssr-manifest.json");
    const plugin = ssrMetadataGeneratorPlugin({ output });
    plugin.afterGenerate({
      modules: [
        {
          path: "src/child.ts",
          declarations: [{ kind: "class", name: "MyChild", tagName: "my-child", "x-ssr": { framework: "vanilla", domComplexity: "minimal", dependencies: [], needsLightDomChildren: false, needsAncestorStack: false } }],
        },
        {
          path: "src/counter.svelte",
          declarations: [{ kind: "class", name: "Counter", tagName: "svelte-counter" }],
        },
      ],
    });
    const manifest = JSON.parse(readFileSync(output, "utf8"));
    assert.deepEqual(manifest["svelte-counter"], {
      framework: "vanilla",
      domComplexity: "full",
      dependencies: ["my-child"],
      needsLightDomChildren: false,
      needsAncestorStack: false,
    });
    assert.equal(manifest["my-child"].domComplexity, "minimal");
  } finally {
    process.chdir(previous);
  }
});
