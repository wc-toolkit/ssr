import { test } from "node:test";
import assert from "node:assert/strict";
import { cem, createTestSsr, readExample } from "./helpers.mjs";
import {
  renderResponse,
  createRequestHandler,
  astroMiddleware,
  sveltekitHandle,
} from "../packages/wc-ssr-host/dist/middleware.js";

const ssr = await createTestSsr({
  manifest: cem([{ kind: "class", name: "MyCounter", tagName: "my-counter" }]),
  components: readExample("examples/components.js"),
});

const page = () =>
  new Response('<main><my-counter start="4"></my-counter></main>', {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "content-length": "99" },
  });

test("renderResponse renders HTML bodies and keeps status and headers", async () => {
  const response = await renderResponse(ssr, page());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(response.headers.get("content-length"), null);
  assert.equal(
    await response.text(),
    '<main><my-counter start="4"><template shadowrootmode="open"><p>count: 4</p></template></my-counter></main>',
  );
});

test("renderResponse passes non-HTML responses through unchanged", async () => {
  const json = new Response('{"a":"<my-counter></my-counter>"}', { headers: { "content-type": "application/json" } });
  assert.equal(await (await renderResponse(ssr, json)).text(), '{"a":"<my-counter></my-counter>"}');
});

test("createRequestHandler wraps a Web Request handler", async () => {
  const handler = createRequestHandler(ssr, () => page());
  const response = await handler(new Request("https://example.test/"));
  assert.match(await response.text(), /shadowrootmode="open"><p>count: 4/);
});

test("astroMiddleware renders the response from next()", async () => {
  const onRequest = astroMiddleware(ssr);
  const response = await onRequest({}, async () => page());
  assert.match(await response.text(), /count: 4/);
});

test("sveltekitHandle renders the response from resolve()", async () => {
  const handle = sveltekitHandle(ssr);
  const response = await handle({ event: {}, resolve: async () => page() });
  assert.match(await response.text(), /count: 4/);
});
