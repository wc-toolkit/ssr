import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const bundle = readExample("examples/fast/dist/counter.js");

const manifest = ssrManifest([
  { kind: "class", name: "FastCounter", tagName: "fast-counter", "x-ssr": { domComplexity: "full" } },
]);

const ssr = await createTestSsr({ manifest, components: bundle });

test("renders a FAST element on the full tier, from attributes", () => {
  assert.match(
    ssr.render('<fast-counter start="3"></fast-counter>'),
    /^<fast-counter start="3"><template shadowrootmode="open"><!---->.*<p>count: 3<!---->.*<\/p><\/template><\/fast-counter>$/,
  );
});

test("hydrates FAST properties from state on the full tier", () => {
  assert.match(
    ssr.render("<fast-counter></fast-counter>", { state: { "fast-counter": { start: 9 } } }),
    /<p>count: 9<!---->/,
  );
});
