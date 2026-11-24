import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTestSsr, readExample } from "./helpers.mjs";

const manifest = JSON.parse(readFileSync(new URL("../examples/manifest/custom-elements.json", import.meta.url), "utf8"));

test("the analyzer-generated manifest drives the Lit render, with its styles emitted once", async () => {
  const ssr = await createTestSsr({ manifest, components: readExample("examples/lit/dist/counter.js") });
  const html = ssr.render('<lit-counter start="3"></lit-counter>');
  const styleCount = (html.match(/<style>/g) ?? []).length;
  assert.equal(styleCount, 1, "expected one <style> in the shadow root");
});
