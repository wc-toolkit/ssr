import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const bundle = readExample("examples/stencil/dist-bundle/counter.js");
const manifest = ssrManifest([
  { kind: "class", name: "StencilCounter", tagName: "stencil-counter", "x-ssr": { domComplexity: "full" } },
]);
const ssr = await createTestSsr({ manifest, components: bundle });

test("renders a Stencil element on the full tier, from attributes", () => {
  assert.equal(
    ssr.render('<stencil-counter start="3"></stencil-counter>'),
    '<stencil-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></stencil-counter>',
  );
});

test("hydrates Stencil props from state on the full tier", () => {
  assert.equal(
    ssr.render("<stencil-counter></stencil-counter>", { state: { "stencil-counter": { start: 9 } } }),
    '<stencil-counter><template shadowrootmode="open"><p>count: 9</p></template></stencil-counter>',
  );
});
