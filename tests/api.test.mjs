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
  const response = await renderResponse(handwritten, new Response("<p>hi</p>", { headers: { "content-type": "text/html" } }));
  assert.equal(await response.text(), "<p data-handwritten>hi</p>");

  const handler = createRequestHandler(handwritten, () => new Response("<p>x</p>", { headers: { "content-type": "text/html" } }));
  assert.equal(await (await handler(new Request("http://localhost/"))).text(), "<p data-handwritten>x</p>");
});

test("the real renderer works through renderResponse exactly as a plain Ssr would", async () => {
  const ssr = await createTestSsr({ manifest, components });
  const page = '<main><my-counter start="3"></my-counter></main>';
  const response = await renderResponse(ssr, new Response(page, { headers: { "content-type": "text/html" } }));
  assert.equal(await response.text(), ssr.render(page));
});
