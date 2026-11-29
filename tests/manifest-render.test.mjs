import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTestSsr, readExample } from "./helpers.mjs";

const manifest = JSON.parse(
  readFileSync(new URL("../examples/manifest/custom-elements.generator.json", import.meta.url), "utf8"),
);
const analyzed = JSON.parse(
  readFileSync(new URL("../examples/manifest/custom-elements.json", import.meta.url), "utf8"),
);

test("the examples manifest drives the Lit render, with its styles emitted once", async () => {
  const ssr = await createTestSsr({ manifest, components: readExample("examples/lit/dist/counter.js") });
  const html = ssr.render('<lit-counter start="3"></lit-counter>');
  assert.equal((html.match(/<style>/g) ?? []).length, 1, "expected one <style> in the shadow root");
});

test("the examples manifest drives the FAST render", async () => {
  const ssr = await createTestSsr({ manifest, components: readExample("examples/fast/dist/counter.js") });
  assert.match(ssr.render('<fast-counter start="3"></fast-counter>'), /<p>count: 3<!---->/);
});

test("the examples manifest drives the Stencil render", async () => {
  const ssr = await createTestSsr({ manifest, components: readExample("examples/stencil/dist-bundle/counter.js") });
  assert.equal(
    ssr.render('<stencil-counter start="3"></stencil-counter>'),
    '<stencil-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></stencil-counter>',
  );
});

test("the analyzer and cem-generator manifests give every example element the same x-ssr", () => {
  const ssrByTag = (doc) =>
    new Map(
      doc.modules.flatMap((module) =>
        (module.declarations ?? []).filter((d) => d.tagName).map((d) => [d.tagName, d["x-ssr"] ?? null]),
      ),
    );
  const fromAnalyzer = ssrByTag(analyzed);
  const fromGenerator = ssrByTag(manifest);
  const byName = (a, b) => a.localeCompare(b);
  assert.deepEqual([...fromGenerator.keys()].sort(byName), [...fromAnalyzer.keys()].sort(byName));
  for (const [tag, ssr] of fromAnalyzer) assert.deepEqual(fromGenerator.get(tag), ssr, tag);
});
