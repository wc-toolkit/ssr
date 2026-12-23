import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const bundle = readExample("examples/lwc/dist/counter.js");
const manifest = ssrManifest([{ kind: "class", name: "Counter", tagName: "c-counter", "x-ssr": { domComplexity: "full" } }]);

const ssr = await createTestSsr({ manifest, components: bundle });

test("renders an LWC element on the full tier, from attributes", () => {
  assert.equal(
    ssr.render('<c-counter start="3"></c-counter>'),
    '<c-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></c-counter>',
  );
});

test("hydrates LWC @api properties from state on the full tier", () => {
  assert.equal(
    ssr.render("<c-counter></c-counter>", { state: { "c-counter": { start: 9 } } }),
    '<c-counter><template shadowrootmode="open"><p>count: 9</p></template></c-counter>',
  );
});
