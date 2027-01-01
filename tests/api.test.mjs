import { test } from "node:test";
import assert from "node:assert/strict";
import { createSsr } from "../packages/ssr/dist/index.js";
import { renderResponse } from "../packages/ssr/dist/middleware.js";
import { createTestSsr, ssrManifest, readExample, wasm } from "./helpers.mjs";

const manifest = ssrManifest([{ kind: "class", name: "MyCounter", tagName: "my-counter" }]);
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

  const handler = async () =>
    renderResponse(handwritten, new Response("<p>x</p>", { headers: { "content-type": "text/html" } }));
  assert.equal(await (await handler(new Request("http://localhost/"))).text(), "<p data-handwritten>x</p>");
});

test("renderResponse accepts per-response state and removes stale representation headers", async () => {
  const cardManifest = ssrManifest([{ kind: "class", name: "MyCard", tagName: "my-card", "x-ssr": { dependencies: [] } }]);
  const ssr = await createTestSsr({ manifest: cardManifest, components });
  const page = "<my-card></my-card>";
  const response = await renderResponse(
    ssr,
    new Response(page, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-length": "17",
        "content-encoding": "gzip",
        etag: '"original"',
        "last-modified": "Wed, 21 Oct 2015 07:28:00 GMT",
        "content-range": "bytes 0-16/17",
        "accept-ranges": "bytes",
      },
    }),
    { state: { "my-card": { items: ["from this request"] } } },
  );

  assert.match(await response.text(), /<li>from this request<\/li>/);
  for (const header of ["content-length", "content-encoding", "etag", "last-modified", "content-range", "accept-ranges"]) {
    assert.equal(response.headers.get(header), null, `${header} is removed after rewriting`);
  }
});

test("the real renderer works through renderResponse exactly as a plain Ssr would", async () => {
  const ssr = await createTestSsr({ manifest, components });
  const page = '<main><my-counter start="3"></my-counter></main>';
  const response = await renderResponse(ssr, new Response(page, { headers: { "content-type": "text/html" } }));
  assert.equal(await response.text(), ssr.render(page));
});

test("without a manifest, every element the components define remains renderable", async () => {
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
    manifest: ssrManifest([{ kind: "class", name: "Other", tagName: "other-tag" }]),
  });
  assert.equal(ssr.render('<my-counter start="3"></my-counter>'), '<my-counter start="3"></my-counter>');
});

test("the manifest is read when createSsr is called, not on each render", async () => {
  const declarations = [{ kind: "class", name: "MyCounter", tagName: "my-counter", "x-ssr": { domComplexity: "full" } }];
  const manifestObject = JSON.parse(ssrManifest(declarations));
  const expected = (await createSsr({ wasm, components, manifest: JSON.parse(ssrManifest(declarations)) })).render(
    '<my-counter start="3"></my-counter>',
  );
  const ssr = await createSsr({ wasm, components, manifest: manifestObject });
  for (const tag of Object.keys(manifestObject)) delete manifestObject[tag];
  assert.equal(ssr.render('<my-counter start="3"></my-counter>'), expected);
  assert.notEqual(expected, '<my-counter start="3"></my-counter>');
});

test("an invalid manifest fails when createSsr is called", async () => {
  await assert.rejects(createSsr({ wasm, components, manifest: "{" }), {
    name: "SsrError",
    message: /invalid manifest/,
  });
});

test("the Node entry loads the bundled wasm when wasm is omitted", async () => {
  const { createSsr: createNodeSsr } = await import("../packages/ssr/dist/node.js");
  const ssr = await createNodeSsr({ components });
  assert.equal(
    ssr.render('<my-counter start="3"></my-counter>'),
    '<my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter>',
  );
});

test("the main entry requires wasm, with a message that points to the Node entry", async () => {
  await assert.rejects(createSsr({ components }), /import createSsr from '@wc-toolkit\/ssr'/);
});
