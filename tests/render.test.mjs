import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRenderer } from "./host.mjs";

const components = readFileSync(new URL("../examples/components.js", import.meta.url), "utf8");

const cem = (declarations) =>
  JSON.stringify({
    schemaVersion: "1.0.0",
    modules: [{ kind: "javascript-module", path: "components.js", declarations }],
  });

const manifest = cem([
  { kind: "class", name: "MyCounter", tagName: "my-counter" },
  { kind: "class", name: "MyCard", tagName: "my-card", "x-ssr": { dependencies: [] } },
  {
    kind: "class",
    name: "MyBadge",
    tagName: "my-badge",
    "x-ssr": { staticStyles: ".badge { color: red; }" },
  },
  { kind: "class", name: "MyApp", tagName: "my-app", "x-ssr": { dependencies: ["my-counter"] } },
  { kind: "class", name: "MyRaw", tagName: "my-raw" },
  { kind: "class", name: "MyLoop", tagName: "my-loop", "x-ssr": { dependencies: ["my-loop"] } },
  { kind: "class", name: "MyEcho", tagName: "my-echo", "x-ssr": { needsAncestorStack: true } },
  { kind: "class", name: "MyHidden", tagName: "my-hidden", "x-ssr": { domComplexity: "client-only" } },
  { kind: "class", name: "MyFull", tagName: "my-full", "x-ssr": { domComplexity: "full" } },
  { kind: "class", name: "MyLight", tagName: "my-light", "x-ssr": { needsLightDomChildren: true } },
]);

const renderer = await createRenderer();
const render = (rawHtml, stateJson = "{}", manifestJson = manifest) =>
  renderer({ rawHtml, manifestJson, componentBundleJs: components, stateJson });

test("renders a Vanilla element into a Declarative Shadow DOM template", async () => {
  const html = await render('<div class="page"><my-counter start="3"></my-counter></div>');
  assert.equal(
    html,
    '<div class="page"><my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter></div>',
  );
});

test("leaves client-only, unknown, and undeclared elements untouched", async () => {
  const html = await render("<my-hidden></my-hidden><x-unknown></x-unknown>");
  assert.equal(html, "<my-hidden></my-hidden><x-unknown></x-unknown>");
});

test("hydrates complex props from state keyed by tag name", async () => {
  const html = await render("<my-card></my-card>", JSON.stringify({ "my-card": { items: ["a", "b"] } }));
  assert.equal(
    html,
    '<my-card><template shadowrootmode="open"><style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>a</li><li>b</li></ul></template></my-card>',
  );
});

test("injects staticStyles inside the shadow template", async () => {
  const html = await render("<my-badge></my-badge>");
  assert.equal(
    html,
    '<my-badge><template shadowrootmode="open"><style>.badge { color: red; }</style><span class="badge">new</span></template></my-badge>',
  );
});

test("renders dependencies recursively inside the parent's shadow root", async () => {
  const html = await render("<my-app></my-app>");
  assert.equal(
    html,
    '<my-app><template shadowrootmode="open"><section><my-counter start="7"><template shadowrootmode="open"><p>count: 7</p></template></my-counter></section></template></my-app>',
  );
});

test("does not recurse into components without dependencies", async () => {
  const html = await render("<my-raw></my-raw>");
  assert.equal(
    html,
    '<my-raw><template shadowrootmode="open"><my-counter start="1"></my-counter></template></my-raw>',
  );
});

test("renders light DOM children of a rendered component", async () => {
  const html = await render('<my-card><my-counter start="2"></my-counter></my-card>');
  assert.match(html, /<my-card><template shadowrootmode="open">.*<\/template><my-counter start="2"><template shadowrootmode="open"><p>count: 2<\/p><\/template><\/my-counter><\/my-card>/);
});

test("passes the ancestor stack to components that need it", async () => {
  const html = await render("<div><section><my-echo></my-echo></section></div>");
  assert.equal(
    html,
    '<div><section><my-echo><template shadowrootmode="open"><p>div>section</p></template></my-echo></section></div>',
  );
});

test("stops with an error when nesting exceeds the depth limit", async () => {
  await assert.rejects(render("<my-loop></my-loop>"), /maximum nesting depth of 15 exceeded/);
});

test("reports unimplemented domComplexity and light DOM options as errors", async () => {
  await assert.rejects(render("<my-full></my-full>"), /domComplexity "full" is not implemented yet/);
  await assert.rejects(render("<my-light></my-light>"), /needsLightDomChildren is not implemented yet/);
});
