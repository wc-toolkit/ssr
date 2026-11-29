import { test } from "node:test";
import assert from "node:assert/strict";
import { createSsr } from "../packages/wc-ssr-host/dist/index.js";
import { createRequestHandler, renderResponse } from "../packages/wc-ssr-host/dist/middleware.js";
import { createTestSsr, cem, readExample, wasm } from "./helpers.mjs";

const manifest = cem([{ kind: "class", name: "MyCounter", tagName: "my-counter" }]);
const components = readExample("examples/components.js");

test("createSsr returns an object whose render output has no profile data", async () => {
  const ssr = await createSsr({ wasm, manifest, components });
  assert.equal(typeof ssr.render, "function");
  assert.equal(typeof ssr.renderProfiled, "function");
  const html = ssr.render('<my-counter start="3"></my-counter>');
  assert.equal(typeof html, "string");
  assert.equal(html, '<my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter>');
});

test("a hand-written Ssr with only render works with the middleware helpers", async () => {
  const handwritten = { render: (html) => html.replace("<p>", "<p data-handwritten>") };
  const response = await renderResponse(
    handwritten,
    new Response("<p>hi</p>", { headers: { "content-type": "text/html" } }),
  );
  assert.equal(await response.text(), "<p data-handwritten>hi</p>");

  const handler = createRequestHandler(
    handwritten,
    () => new Response("<p>x</p>", { headers: { "content-type": "text/html" } }),
  );
  assert.equal(await (await handler(new Request("http://localhost/"))).text(), "<p data-handwritten>x</p>");
});

test("the real renderer works through renderResponse exactly as a plain Ssr would", async () => {
  const ssr = await createTestSsr({ manifest, components });
  const page = '<main><my-counter start="3"></my-counter></main>';
  const response = await renderResponse(ssr, new Response(page, { headers: { "content-type": "text/html" } }));
  assert.equal(await response.text(), ssr.render(page));
});

test("without a manifest, every element the components define renders as minimal", async () => {
  const ssr = await createSsr({ wasm, components });
  assert.equal(
    ssr.render('<my-counter start="3"></my-counter>'),
    '<my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter>',
  );
});

test("with a manifest, elements it does not list are left untouched", async () => {
  const ssr = await createSsr({
    wasm,
    components,
    manifest: cem([{ kind: "class", name: "Other", tagName: "other-tag" }]),
  });
  assert.equal(ssr.render('<my-counter start="3"></my-counter>'), '<my-counter start="3"></my-counter>');
});

test("the Node entry loads the bundled wasm when wasm is omitted", async () => {
  const { createSsr: createNodeSsr } = await import("../packages/wc-ssr-host/dist/node.js");
  const ssr = await createNodeSsr({ components });
  assert.equal(
    ssr.render('<my-counter start="3"></my-counter>'),
    '<my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter>',
  );
});

test("the main entry requires wasm, with a message that points to the Node entry", async () => {
  await assert.rejects(createSsr({ components }), /import createSsr from '@wc-toolkit\/wc-ssr'/);
});
