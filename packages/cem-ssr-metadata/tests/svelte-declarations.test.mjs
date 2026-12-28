import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ssrMetadataGeneratorPlugin } from "../dist/generator.js";

test("an element declared from a non-script file gets a full-tier entry; script files are left to the class rules", () => {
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
        {
          path: "src/card.vue",
          declarations: [{ kind: "class", name: "Card", tagName: "vue-card" }],
        },
        {
          path: "src/plain.js",
          declarations: [{ kind: "class", name: "Plain", tagName: "js-plain" }],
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
    assert.equal(manifest["vue-card"].domComplexity, "full");
    assert.equal(manifest["js-plain"], undefined);
  } finally {
    process.chdir(previous);
  }
});
