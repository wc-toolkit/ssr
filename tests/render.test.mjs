import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

const components = readExample("examples/components.js");

const manifest = ssrManifest([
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
  { kind: "class", name: "MyPanel", tagName: "my-panel", "x-ssr": { needsLightDomChildren: true } },
]);

const ssr = await createTestSsr({ manifest, components });
const render = (rawHtml, state = {}) => ssr.render(rawHtml, { state });

test("renders a Vanilla element into a Declarative Shadow DOM template", () => {
  assert.equal(
    render('<div class="page"><my-counter start="3"></my-counter></div>'),
    '<div class="page"><my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter></div>',
  );
});

test("leaves client-only, unknown, and undeclared elements untouched", () => {
  assert.equal(
    render("<my-hidden></my-hidden><x-unknown></x-unknown>"),
    "<my-hidden></my-hidden><x-unknown></x-unknown>",
  );
});

test("hydrates complex props from state keyed by tag name", () => {
  assert.equal(
    render("<my-card></my-card>", { "my-card": { items: ["a", "b"] } }),
    '<my-card><template shadowrootmode="open"><style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>a</li><li>b</li></ul></template></my-card>',
  );
});

test("injects staticStyles inside the shadow template", () => {
  assert.equal(
    render("<my-badge></my-badge>"),
    '<my-badge><template shadowrootmode="open"><style>.badge { color: red; }</style><span class="badge">new</span></template></my-badge>',
  );
});

test("renders dependencies recursively inside the parent's shadow root", () => {
  assert.equal(
    render("<my-app></my-app>"),
    '<my-app><template shadowrootmode="open"><section><my-counter start="7"><template shadowrootmode="open"><p>count: 7</p></template></my-counter></section></template></my-app>',
  );
});

test("does not recurse into components without dependencies", () => {
  assert.equal(
    render("<my-raw></my-raw>"),
    '<my-raw><template shadowrootmode="open"><my-counter start="1"></my-counter></template></my-raw>',
  );
});

test("renders light DOM children of a rendered component", () => {
  assert.match(
    render('<my-card><my-counter start="2"></my-counter></my-card>'),
    /<my-card><template shadowrootmode="open">.*<\/template><my-counter start="2"><template shadowrootmode="open"><p>count: 2<\/p><\/template><\/my-counter><\/my-card>/,
  );
});

test("passes the ancestor stack to components that need it", () => {
  assert.equal(
    render("<div><section><my-echo></my-echo></section></div>"),
    '<div><section><my-echo><template shadowrootmode="open"><p>div section</p></template></my-echo></section></div>',
  );
});

test("stops with an error when nesting exceeds the depth limit", async () => {
  // Its own manifest: a document with an ancestor-tracking component runs on the full tier,
  // where a self-rendering component overflows the stack before the depth limit applies.
  const loop = await createTestSsr({
    manifest: ssrManifest([{ kind: "class", name: "MyLoop", tagName: "my-loop", "x-ssr": { dependencies: ["my-loop"] } }]),
    components,
  });
  assert.throws(() => loop.render("<my-loop></my-loop>"), /maximum nesting depth of 15 exceeded/);
});

test("passes captured light DOM children to components that need them", () => {
  assert.equal(
    render('<my-panel><span class="a">hi &amp; <b>bye</b></span><!-- note --></my-panel>'),
    '<my-panel><template shadowrootmode="open"><div class="panel"><span class="a">hi &amp; <b>bye</b></span><!-- note --></div></template><span class="a">hi &amp; <b>bye</b></span><!-- note --></my-panel>',
  );
});

test("captures light DOM for each host in document order", () => {
  assert.equal(
    render("<my-panel>one</my-panel><p><my-panel>two</my-panel></p>"),
    '<my-panel><template shadowrootmode="open"><div class="panel">one</div></template>one</my-panel><p><my-panel><template shadowrootmode="open"><div class="panel">two</div></template>two</my-panel></p>',
  );
});

test("full tier renders Vanilla elements the same as the minimal tier", async () => {
  const fullManifest = ssrManifest([{ kind: "class", name: "MyCard", tagName: "my-card", "x-ssr": { domComplexity: "full" } }]);
  const full = await createTestSsr({ manifest: fullManifest, components });
  const state = { "my-card": { items: ["a", "b"] } };
  assert.equal(full.render("<my-card></my-card>", { state }), render("<my-card></my-card>", state));
});
