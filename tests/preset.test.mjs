import { test } from "node:test";
import assert from "node:assert/strict";
import { createPreset, clearServerShadowRootsScript, SsrError } from "../packages/ssr/dist/index.js";
import { createPreset as createNodePreset } from "../packages/ssr/dist/node.js";
import { ssrManifest, readExample, wasm } from "./helpers.mjs";

const manifest = ssrManifest([{ kind: "class", name: "MyCounter", tagName: "my-counter" }]);
const components = readExample("examples/components.js");
const counter = '<my-counter start="3"></my-counter>';
const rendered = '<my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter>';

test("renderPage renders with the preset's wasm and per-render state", async () => {
  const preset = createPreset({ wasm, manifest, components });
  assert.equal(await preset.renderPage(counter), rendered);
  const withState = await preset.renderPage('<my-counter start="9"></my-counter>', {
    state: { "my-counter": { start: 9 } },
  });
  assert.match(withState, /count: 9/);
});

test("head is empty for a vanilla manifest under auto, and the replace script for a Lit manifest", () => {
  assert.equal(createPreset({ wasm, manifest, components }).head(), "");
  const lit = ssrManifest([{ tagName: "my-counter", "x-ssr": { framework: "lit", domComplexity: "full" } }]);
  assert.equal(createPreset({ wasm, manifest: lit, components }).head(), clearServerShadowRootsScript);
});

test("head follows the hydration option when it is set", () => {
  assert.equal(createPreset({ wasm, manifest, components, hydration: "replace" }).head(), clearServerShadowRootsScript);
  const lit = ssrManifest([{ tagName: "my-counter", "x-ssr": { framework: "lit", domComplexity: "full" } }]);
  assert.equal(createPreset({ wasm, manifest: lit, components, hydration: "keep" }).head(), "");
});

test("getSsr reuses one renderer per wasm module and creates a new one for another", async () => {
  const module = new WebAssembly.Module(wasm);
  const preset = createPreset({ wasm: module, manifest, components });
  const first = await preset.getSsr();
  assert.equal(await preset.getSsr(), first);
  assert.equal(await preset.getSsr(module), first);

  const other = await preset.getSsr(new WebAssembly.Module(wasm));
  assert.notEqual(other, first);
  assert.equal(other.render(counter), rendered);
});

test("renderPage accepts a per-call wasm override", async () => {
  const preset = createPreset({ manifest, components });
  const module = new WebAssembly.Module(wasm);
  assert.equal(await preset.renderPage(counter, { wasm: module }), rendered);
});

test("a failed renderer is not cached, so the next call tries again", async () => {
  const preset = createPreset({ wasm, manifest, components: undefined });
  const first = preset.getSsr();
  await assert.rejects(first, SsrError);
  assert.notEqual(preset.getSsr(), first);
  await assert.rejects(preset.renderPage(counter), SsrError);
});

test("the main entry requires wasm, the Node entry loads the bundled module", async () => {
  await assert.rejects(createPreset({ manifest, components }).renderPage(counter), /`wasm` is required/);
  assert.equal(await createNodePreset({ manifest, components }).renderPage(counter), rendered);
});

test("middleware.response rewrites HTML, accepts per-response state, and passes other responses through", async () => {
  const preset = createPreset({ wasm, manifest, components });
  const html = await preset.middleware.response(
    new Response(`<main>${counter}</main>`, { headers: { "content-type": "text/html" } }),
  );
  assert.equal(await html.text(), `<main>${rendered}</main>`);

  const cardManifest = ssrManifest([{ kind: "class", name: "MyCard", tagName: "my-card", "x-ssr": { dependencies: [] } }]);
  const cards = createPreset({ wasm, manifest: cardManifest, components });
  const cardResponse = await cards.middleware.response(
    new Response("<my-card></my-card>", { headers: { "content-type": "text/html" } }),
    { state: { "my-card": { items: ["from preset state"] } } },
  );
  assert.match(await cardResponse.text(), /<li>from preset state<\/li>/);

  const json = await preset.middleware.response(
    new Response('{"ok":true}', { headers: { "content-type": "application/json" } }),
  );
  assert.equal(await json.text(), '{"ok":true}');
});
