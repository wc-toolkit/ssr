import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const bundle = readExample("examples/lit/dist/counter.js");

const litManifest = (domComplexity) =>
  ssrManifest([{ kind: "class", name: "LitCounter", tagName: "lit-counter", "x-ssr": { domComplexity } }]);

test("renders a Lit element on the full tier, from attributes", async () => {
  const ssr = await createTestSsr({ manifest: litManifest("full"), components: bundle });
  const html = ssr.render('<lit-counter start="3"></lit-counter>');
  assert.match(
    html,
    /^<lit-counter start="3"><template shadowrootmode="open"><!---->.*<p>count: <!--\?lit\$\d+\$-->3<\/p>/,
  );
});

test("hydrates Lit properties from state on the full tier", async () => {
  const ssr = await createTestSsr({ manifest: litManifest("full"), components: bundle });
  const html = ssr.render("<lit-counter></lit-counter>", { state: { "lit-counter": { start: 5 } } });
  assert.match(html, /<p>count: <!--\?lit\$\d+\$-->5<\/p>/);
});

test("without a manifest, a Lit component renders on the full tier", async () => {
  const ssr = await createTestSsr({ components: bundle });
  const html = ssr.render('<lit-counter start="3"></lit-counter>');
  assert.match(html, /<p>count: <!--\?lit\$\d+\$-->3<\/p>/);
});

test("Lit does not load on the minimal tier", async () => {
  const ssr = await createTestSsr({ manifest: litManifest("minimal"), components: bundle });
  assert.throws(() => ssr.render('<lit-counter start="3"></lit-counter>'), /document is not defined/);
});
