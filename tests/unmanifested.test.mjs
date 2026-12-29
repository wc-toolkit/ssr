import { test } from "node:test";
import assert from "node:assert/strict";
import { createSsr } from "../packages/ssr/dist/index.js";
import { wasm } from "./helpers.mjs";

const components = `customElements.define("my-card", class extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: "open" }).innerHTML = "<p>card</p>"; }
});`;
const manifest = JSON.stringify({ "my-card": { framework: "vanilla", domComplexity: "minimal" } });

test("warns once per tag that the manifest does not list", async () => {
  const warnings = [];
  const ssr = await createSsr({ wasm, components, manifest, onWarning: (message) => warnings.push(message) });
  ssr.render('<my-card></my-card><other-widget></other-widget><other-widget></other-widget>');
  ssr.render("<other-widget></other-widget>");
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /<other-widget> is not in the manifest/);
});

test("does not warn for tags the manifest lists", async () => {
  const warnings = [];
  const ssr = await createSsr({ wasm, components, manifest, onWarning: (message) => warnings.push(message) });
  ssr.render('<my-card></my-card>');
  assert.deepEqual(warnings, []);
});

test("does not warn without a manifest, since every element renders", async () => {
  const warnings = [];
  const ssr = await createSsr({ wasm, components, onWarning: (message) => warnings.push(message) });
  ssr.render("<other-widget></other-widget>");
  assert.deepEqual(warnings, []);
});

test("onWarning: false silences the warning", async () => {
  const ssr = await createSsr({ wasm, components, manifest, onWarning: false });
  assert.doesNotThrow(() => ssr.render("<other-widget></other-widget>"));
});

test("renderProfiled also warns", async () => {
  const warnings = [];
  const ssr = await createSsr({ wasm, components, manifest, onWarning: (message) => warnings.push(message) });
  ssr.renderProfiled("<other-widget></other-widget>");
  assert.equal(warnings.length, 1);
});
