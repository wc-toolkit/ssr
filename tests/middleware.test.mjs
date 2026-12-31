import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";
import { renderResponse, solidStartMiddleware, nitroRenderHook, eleventyTransform } from "../packages/ssr/dist/middleware.js";

const ssr = await createTestSsr({
  manifest: ssrManifest([{ kind: "class", name: "MyCounter", tagName: "my-counter" }]),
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

// The framework recipes in docs/frameworks.md, run as written.
test("the Next.js recipe renders a route handler's page", async () => {
  const page = async () => new Response("<main><my-counter start=\"4\"></my-counter></main>", { headers: { "content-type": "text/html" } });
  const GET = async (request) => renderResponse(ssr, await page(request));
  const response = await GET(new Request("https://example.test/"));
  assert.match(await response.text(), /shadowrootmode="open"><p>count: 4/);
});

test("the Astro recipe renders the response from next()", async () => {
  const onRequest = async (context, next) => renderResponse(ssr, await next());
  const response = await onRequest({}, async () => page());
  assert.match(await response.text(), /count: 4/);
});

test("the SvelteKit recipe renders the response from resolve()", async () => {
  const handle = async ({ event, resolve }) => renderResponse(ssr, await resolve(event));
  const response = await handle({ event: {}, resolve: async () => page() });
  assert.match(await response.text(), /count: 4/);
});

test("the TanStack Start recipe rewrites the response returned by next()", async () => {
  const middleware = async ({ next }) => {
    const result = await next();
    result.response = await renderResponse(ssr, result.response);
    return result;
  };
  const result = await middleware({ next: async () => ({ response: page() }) });
  assert.equal(result.response.status, 200);
  assert.match(await result.response.text(), /count: 4/);
});

test("solidStartMiddleware renders the body from next() using the headers on event.res", async () => {
  const middleware = solidStartMiddleware(ssr);
  const event = {
    res: {
      headers: new Headers({
        "content-type": "text/html",
        "content-length": "99",
        "content-encoding": "gzip",
        etag: '"original"',
      }),
      status: 201,
    },
  };
  const response = await middleware(event, async () => ({
    body: new Response('<my-counter start="4"></my-counter>').body,
  }));
  assert.ok(response instanceof Response);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("content-length"), null);
  assert.equal(response.headers.get("content-encoding"), null);
  assert.equal(response.headers.get("etag"), null);
  assert.match(await response.text(), /count: 4/);
});

test("solidStartMiddleware passes non-HTML bodies through unchanged", async () => {
  const middleware = solidStartMiddleware(ssr);
  const event = { res: { headers: new Headers({ "content-type": "application/json" }) } };
  const result = { body: '{"a":"<my-counter></my-counter>"}' };
  assert.equal(await middleware(event, async () => result), result);
});

test("nitroRenderHook rewrites a string body in place and skips other bodies", async () => {
  const hook = nitroRenderHook(ssr);
  const html = { body: '<my-counter start="4"></my-counter>' };
  hook(html);
  assert.match(html.body, /count: 4/);

  const stream = { body: new ReadableStream() };
  hook(stream);
  assert.ok(stream.body instanceof ReadableStream);
});

test("eleventyTransform renders .html outputs and passes other outputs through", () => {
  const transform = eleventyTransform(ssr);
  assert.match(transform('<my-counter start="4"></my-counter>', "_site/index.html"), /count: 4/);
  assert.equal(transform('<my-counter start="4"></my-counter>', "_site/feed.xml"), '<my-counter start="4"></my-counter>');
  assert.equal(transform("<my-counter></my-counter>", false), "<my-counter></my-counter>");
});
