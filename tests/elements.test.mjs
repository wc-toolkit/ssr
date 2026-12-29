import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const element = (tagName, tier) =>
  ssrManifest([
    {
      kind: "class",
      name: tagName,
      tagName,
      "x-ssr": { framework: "vanilla", domComplexity: tier, dependencies: [], needsLightDomChildren: false, needsAncestorStack: false },
    },
  ]);

test("renders a Preact custom element on the full tier", async () => {
  const bundle = readExample("examples/elements/dist/preact.js");
  const ssr = await createTestSsr({ manifest: element("preact-counter", "full"), components: bundle });
  assert.match(ssr.render('<preact-counter start="3"></preact-counter>'), /<p>count: 3<\/p>/);
});

test("renders a Solid custom element on the full tier", async () => {
  const bundle = readExample("examples/elements/dist/solid.js");
  const ssr = await createTestSsr({ manifest: element("solid-counter", "full"), components: bundle });
  assert.match(ssr.render('<solid-counter start="3"></solid-counter>'), /<p>count: 3<\/p>/);
});

test("renders a Svelte custom element on the full tier", async () => {
  const bundle = readExample("examples/elements/dist/svelte.js");
  const ssr = await createTestSsr({ manifest: element("svelte-counter", "full"), components: bundle });
  assert.match(ssr.render('<svelte-counter start="3"></svelte-counter>'), /<p>count: 3<\/p>/);
});

test("renders an Angular Elements component on the full tier", { skip: "Angular Elements connects without error but renders nothing on the server yet" }, async () => {
  const bundle = readExample("examples/elements/dist/angular.js");
  const ssr = await createTestSsr({ manifest: element("angular-counter", "full"), components: bundle });
  assert.match(ssr.render('<angular-counter start="3"></angular-counter>'), /<p>count: 3<\/p>/);
});

test("constructs a custom element without arguments, as browsers do", async () => {
  const bundle = `customElements.define("arg-probe", class extends HTMLElement {
    constructor(injector) {
      super();
      this.injected = injector === undefined ? "none" : typeof injector;
    }
    connectedCallback() {
      this.attachShadow({ mode: "open" }).innerHTML = "<i>" + this.injected + "</i>";
    }
  });`;
  const ssr = await createTestSsr({ manifest: element("arg-probe", "full"), components: bundle });
  assert.match(ssr.render("<arg-probe></arg-probe>"), /<i>none<\/i>/);
});

test("renders a Vue custom element on the full tier", async () => {
  const bundle = readExample("examples/elements/dist/vue.js");
  const ssr = await createTestSsr({ manifest: element("vue-counter", "full"), components: bundle });
  assert.match(ssr.render('<vue-counter start="3"></vue-counter>'), /<p>count: 3<\/p>/);
});
