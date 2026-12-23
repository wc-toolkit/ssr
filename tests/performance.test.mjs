import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const components = `${readExample("examples/components.js")}
customElements.define("boom-el", class extends HTMLElement {
  connectedCallback() {
    throw new Error("boom in connectedCallback");
  }
});
customElements.define("empty-error-el", class extends HTMLElement {
  connectedCallback() {
    throw new Error();
  }
});
let renders = 0;
customElements.define("counting-el", class extends HTMLElement {
  connectedCallback() {
    renders++;
    this.attachShadow({ mode: "open" }).innerHTML = "<p>" + renders + "</p>";
  }
});
let poisoned = false;
customElements.define("flaky-el", class extends HTMLElement {
  connectedCallback() {
    if (poisoned) {
      this.attachShadow({ mode: "open" }).innerHTML = "<p>clean</p>";
      return;
    }
    poisoned = true;
    throw new Error("first render fails");
  }
});
`;

const manifest = ssrManifest([
  { kind: "class", name: "MyCounter", tagName: "my-counter" },
  { kind: "class", name: "MyApp", tagName: "my-app", "x-ssr": { dependencies: ["my-counter"] } },
  { kind: "class", name: "MyHidden", tagName: "my-hidden", "x-ssr": { domComplexity: "client-only" } },
  { kind: "class", name: "BoomEl", tagName: "boom-el" },
  { kind: "class", name: "Missing", tagName: "my-missing" },
  { kind: "class", name: "EmptyErrorEl", tagName: "empty-error-el" },
  { kind: "class", name: "CountingEl", tagName: "counting-el" },
  { kind: "class", name: "FlakyEl", tagName: "flaky-el" },
]);

const ssr = await createTestSsr({ manifest, components });
const brokenSsr = await createTestSsr({
  manifest,
  components: "customElements.define('my-counter', class extends HTMLElement { ",
});

test("renderProfiled returns the same HTML as render", () => {
  const html = '<main><my-counter start="3"></my-counter><my-app></my-app></main>';
  const profiled = ssr.renderProfiled(html);
  assert.equal(profiled.html, ssr.render(html));
});

test("renderProfiled reports host and renderer stages with counts", () => {
  const { profile } = ssr.renderProfiled('<my-counter start="3"></my-counter><my-counter></my-counter>');
  for (const key of ["encodeMs", "wasmMs", "decodeMs"]) {
    assert.ok(Number.isFinite(profile.host[key]) && profile.host[key] >= 0, key);
  }
  assert.equal(profile.stages["element.start"].count, 2);
  assert.equal(profile.stages["element.finish"].count, 2);
  assert.equal(profile.stages["element.render_total"].count, 2);
  assert.equal(profile.stages["engine.module_eval"].count, 2, "shim and bundle are evaluated once per render");
  for (const stage of Object.values(profile.stages)) {
    assert.ok(Number.isFinite(stage.ms) && stage.ms >= 0);
  }
});

test("plain render does not return profile data", () => {
  assert.equal(typeof ssr.render("<my-counter></my-counter>"), "string");
});

test("a page with no eligible element is returned unchanged", () => {
  const html = '<p>no components</p><my-hidden start="1"></my-hidden><x-unknown></x-unknown>';
  assert.equal(ssr.render(html), html);
  assert.equal(ssr.renderProfiled(html).html, html);
});

test("a component bundle that fails to compile is reported on every page, as before", () => {
  const compileError = { name: "SsrError", message: /^ssr-components\.js failed to compile/ };
  assert.throws(() => brokenSsr.render("<p>no components</p>"), compileError);
  assert.throws(() => brokenSsr.render('<my-counter start="1"></my-counter>'), compileError);
});

test("errors thrown by a component's connectedCallback reach the caller with their message", () => {
  assert.throws(() => ssr.render("<boom-el></boom-el>"), { name: "SsrError", message: "boom in connectedCallback" });
});

test("an error with an empty message is reported by its name, as before", () => {
  assert.throws(() => ssr.render("<empty-error-el></empty-error-el>"), { name: "SsrError", message: "Error" });
});

test("a declared element missing from the bundle reports the same error as before", () => {
  assert.throws(() => ssr.render("<my-missing></my-missing>"), {
    name: "SsrError",
    message: "<my-missing> is not defined",
  });
});

test("module state from one render does not reach the next (isolation)", () => {
  assert.equal(
    ssr.render("<counting-el></counting-el>"),
    '<counting-el><template shadowrootmode="open"><p>1</p></template></counting-el>',
  );
  assert.equal(
    ssr.render("<counting-el></counting-el>"),
    '<counting-el><template shadowrootmode="open"><p>1</p></template></counting-el>',
  );
});

test("a failed render does not leave module state behind for the next render", () => {
  // Each render starts from the bundle's initial state, so the flag set by the failed
  // render is gone: the next render fails the same way instead of reaching "clean".
  assert.throws(() => ssr.render("<flaky-el></flaky-el>"), { message: "first render fails" });
  assert.throws(() => ssr.render("<flaky-el></flaky-el>"), { message: "first render fails" });
  assert.equal(
    ssr.render("<counting-el></counting-el>"),
    '<counting-el><template shadowrootmode="open"><p>1</p></template></counting-el>',
  );
});

test("repeated renders keep the process heap bounded", async () => {
  const html = '<main><my-counter start="3"></my-counter><counting-el></counting-el></main>';
  for (let i = 0; i < 20; i++) ssr.render(html);
  const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < 300; i++) ssr.render(html);
  const growth = process.memoryUsage().heapUsed - before;
  assert.ok(growth < 40 * 1024 * 1024, `heap grew by ${(growth / 1024 / 1024).toFixed(1)} MB over 300 renders`);
});
