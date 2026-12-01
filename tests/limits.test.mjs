import { test } from "node:test";
import assert from "node:assert/strict";
import { createSsr, SsrError } from "../packages/wc-ssr/dist/index.js";
import { wasm } from "./helpers.mjs";

const loopingComponent = `customElements.define("loop-el", class extends HTMLElement {
  connectedCallback() { while (true) {} }
});`;

const allocatingComponent = `customElements.define("alloc-el", class extends HTMLElement {
  connectedCallback() {
    const kept = [];
    while (true) kept.push("x".repeat(100000));
  }
});`;

const busyComponent = `customElements.define("busy-el", class extends HTMLElement {
  connectedCallback() {
    const end = Date.now() + 200;
    while (Date.now() < end) {}
    this.attachShadow({ mode: "open" }).innerHTML = "<p>done</p>";
  }
});`;

test("a render that runs past the time limit fails with an SsrError", async () => {
  const ssr = await createSsr({ wasm, components: loopingComponent, limits: { timeoutMs: 200 } });
  const started = Date.now();
  assert.throws(
    () => ssr.render("<loop-el></loop-el>"),
    (error) => error instanceof SsrError && error.message === "render exceeded the time limit of 200 ms",
  );
  assert.ok(Date.now() - started < 5000, "the render stopped near the limit");
});

test("the time limit also covers loading the component bundle", async () => {
  const bundle = `while (true) {}`;
  const ssr = await createSsr({ wasm, components: bundle, limits: { timeoutMs: 200 } });
  assert.throws(() => ssr.render("<p>no components</p>"), /exceeded the time limit of 200 ms/);
});

test("a render that exceeds the memory limit fails with an SsrError", async () => {
  const ssr = await createSsr({ wasm, components: allocatingComponent, limits: { memoryBytes: 8 * 1024 * 1024 } });
  assert.throws(
    () => ssr.render("<alloc-el></alloc-el>"),
    (error) => error instanceof SsrError && error.message === "render exceeded the memory limit of 8388608 bytes",
  );
});

test("a limit failure does not affect the next render", async () => {
  const components = `${loopingComponent}
customElements.define("ok-el", class extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: "open" }).innerHTML = "<p>ok</p>"; }
});`;
  const ssr = await createSsr({ wasm, components, limits: { timeoutMs: 200 } });
  assert.throws(() => ssr.render("<loop-el></loop-el>"), /time limit/);
  assert.equal(ssr.render("<ok-el></ok-el>"), '<ok-el><template shadowrootmode="open"><p>ok</p></template></ok-el>');
});

test("a time limit that is not reached does not fail the render", async () => {
  const ssr = await createSsr({ wasm, components: busyComponent, limits: { timeoutMs: 5000 } });
  assert.match(ssr.render("<busy-el></busy-el>"), /<p>done<\/p>/);
});

test("a limit set to false is disabled", async () => {
  const ssr = await createSsr({ wasm, components: busyComponent, limits: { timeoutMs: false } });
  assert.match(ssr.render("<busy-el></busy-el>"), /<p>done<\/p>/);
  const short = await createSsr({ wasm, components: busyComponent, limits: { timeoutMs: 50 } });
  assert.throws(() => short.render("<busy-el></busy-el>"), /time limit of 50 ms/);
});
