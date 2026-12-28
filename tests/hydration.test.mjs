import { test } from "node:test";
import assert from "node:assert/strict";
import { clearServerShadowRootsScript, hydrationScript } from "../packages/ssr/dist/index.js";

const card = { framework: "vanilla", domComplexity: "minimal" };
const lit = { framework: "lit", domComplexity: "full" };

test("auto returns the replace script for a Lit or Stencil manifest, and nothing otherwise", () => {
  assert.equal(hydrationScript({ manifest: { "my-card": lit } }), clearServerShadowRootsScript);
  assert.equal(hydrationScript({ manifest: { "my-card": { framework: "stencil", domComplexity: "full" } } }), clearServerShadowRootsScript);
  assert.equal(hydrationScript({ manifest: { "my-card": card } }), "");
  assert.equal(hydrationScript(), "");
});

test("auto reads a manifest given as a JSON string, and treats an unparseable one as having no Lit", () => {
  assert.equal(hydrationScript({ manifest: JSON.stringify({ "my-card": lit }) }), clearServerShadowRootsScript);
  assert.equal(hydrationScript({ manifest: "{not json" }), "");
});

test("keep and replace ignore the manifest", () => {
  assert.equal(hydrationScript({ manifest: { "my-card": lit }, mode: "keep" }), "");
  assert.equal(hydrationScript({ manifest: { "my-card": card }, mode: "replace" }), clearServerShadowRootsScript);
});
