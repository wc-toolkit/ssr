import { test } from "node:test";
import assert from "node:assert/strict";
import { cem, createTestSsr, readExample } from "./helpers.mjs";

const bundle = readExample("examples/lwc/dist/counter.js");
const manifest = cem([{ kind: "class", name: "Counter", tagName: "c-counter", "x-ssr": { domComplexity: "full" } }]);

// LWC's bridge relies on the browser's custom element upgrade and lifecycle, which
// linkedom does not reproduce. The bundle loads and defines c-counter; the render
// stays empty. Remove the skip once the full shim matches that protocol.
test("renders an LWC element on the full tier", { skip: "linkedom custom element lifecycle; see README" }, async () => {
  const ssr = await createTestSsr({ manifest, components: bundle });
  assert.equal(
    ssr.render('<c-counter start="3"></c-counter>'),
    '<c-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></c-counter>',
  );
});
