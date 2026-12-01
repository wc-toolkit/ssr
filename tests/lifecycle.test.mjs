import { test } from "node:test";
import assert from "node:assert/strict";
import { createSsr } from "../packages/wc-ssr/dist/index.js";
import { wasm } from "./helpers.mjs";

const components = `
const define = (tag, body) => customElements.define(tag, class extends HTMLElement {
  connectedCallback() { body(this); }
});
define("life-microtask", (el) => {
  const root = el.attachShadow({ mode: "open" });
  root.innerHTML = "<p>before</p>";
  Promise.resolve().then(() => { root.innerHTML = "<p>microtask</p>"; });
});
define("life-timeout", (el) => {
  const root = el.attachShadow({ mode: "open" });
  root.innerHTML = "<p>before</p>";
  setTimeout(() => { root.innerHTML = "<p>timeout</p>"; }, 0);
});
define("life-fetch", (el) => {
  el.attachShadow({ mode: "open" }).innerHTML = "<p>" + typeof fetch + "</p>";
});
define("life-listener", (el) => {
  el.addEventListener("click", () => {});
  el.attachShadow({ mode: "open" }).innerHTML = "<p>listening</p>";
});
define("life-browser-apis", (el) => {
  el.attachShadow({ mode: "open" }).innerHTML =
    "<p>" + typeof requestAnimationFrame + "," + typeof MutationObserver + "</p>";
});
customElements.define("life-order", class extends HTMLElement {
  static get observedAttributes() { return ["label"]; }
  constructor() { super(); this.log = []; }
  attributeChangedCallback(name, _old, value) { this.log.push("attr:" + name + "=" + value); }
  connectedCallback() {
    this.log.push("connected");
    this.attachShadow({ mode: "open" }).innerHTML = "<p>" + this.log.join(",") + "</p>";
  }
  disconnectedCallback() { this.log.push("disconnected"); }
});
`;

const declare = (tagName, tier) => ({ tagName, "x-ssr": tier === "full" ? { domComplexity: "full" } : {} });
const manifestFor = (tags, tier) => ({ modules: [{ declarations: tags.map((tag) => declare(tag, tier)) }] });

const renderBody = (ssr, html) => ssr.render(html).replace(/<template[^>]*>|<\/template>/g, "");

for (const tier of ["minimal", "full"]) {
  test(`${tier} tier: microtasks scheduled in connectedCallback finish before the render returns`, async () => {
    const ssr = await createSsr({ wasm, manifest: manifestFor(["life-microtask"], tier), components });
    assert.equal(renderBody(ssr, "<life-microtask></life-microtask>"), "<life-microtask><p>microtask</p></life-microtask>");
  });

  test(`${tier} tier: attributeChangedCallback runs before connectedCallback`, async () => {
    const ssr = await createSsr({ wasm, manifest: manifestFor(["life-order"], tier), components });
    assert.equal(
      renderBody(ssr, '<life-order label="hi"></life-order>'),
      '<life-order label="hi"><p>attr:label=hi,connected</p></life-order>',
    );
  });

  test(`${tier} tier: disconnectedCallback does not run during a render`, async () => {
    const ssr = await createSsr({ wasm, manifest: manifestFor(["life-order"], tier), components });
    assert.doesNotMatch(renderBody(ssr, '<life-order label="x"></life-order>'), /disconnected/);
  });

  test(`${tier} tier: fetch is not defined, so a component cannot fetch data during a render`, async () => {
    const ssr = await createSsr({ wasm, manifest: manifestFor(["life-fetch"], tier), components });
    assert.equal(renderBody(ssr, "<life-fetch></life-fetch>"), "<life-fetch><p>undefined</p></life-fetch>");
  });

  test(`${tier} tier: addEventListener is accepted and listeners never fire`, async () => {
    const ssr = await createSsr({ wasm, manifest: manifestFor(["life-listener"], tier), components });
    assert.equal(renderBody(ssr, "<life-listener></life-listener>"), "<life-listener><p>listening</p></life-listener>");
  });
}

test("full tier: a setTimeout callback never runs, so the output keeps the content from before the timer", async () => {
  const ssr = await createSsr({ wasm, manifest: manifestFor(["life-timeout"], "full"), components });
  assert.equal(renderBody(ssr, "<life-timeout></life-timeout>"), "<life-timeout><p>before</p></life-timeout>");
});

test("minimal tier: setTimeout is not defined, so a component that calls it fails the render (known gap)", async () => {
  const ssr = await createSsr({ wasm, manifest: manifestFor(["life-timeout"], "minimal"), components });
  assert.throws(() => ssr.render("<life-timeout></life-timeout>"), /setTimeout is not defined/);
});

test("requestAnimationFrame and MutationObserver exist on the full tier only (known gap on minimal)", async () => {
  const minimal = await createSsr({ wasm, manifest: manifestFor(["life-browser-apis"], "minimal"), components });
  const full = await createSsr({ wasm, manifest: manifestFor(["life-browser-apis"], "full"), components });
  assert.equal(renderBody(minimal, "<life-browser-apis></life-browser-apis>"), "<life-browser-apis><p>undefined,undefined</p></life-browser-apis>");
  assert.equal(renderBody(full, "<life-browser-apis></life-browser-apis>"), "<life-browser-apis><p>function,function</p></life-browser-apis>");
});
