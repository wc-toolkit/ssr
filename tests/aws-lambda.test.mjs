import { before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const exampleDir = fileURLToPath(new URL("../examples/aws-lambda/", import.meta.url));
let handler;

before(async () => {
  if (!existsSync(`${exampleDir}dist/components.js`)) {
    throw new Error("examples/aws-lambda is not built; run `pnpm build` first");
  }
  ({ handler } = await import(`${exampleDir}src/index.mjs`));
});

test("the Lambda handler returns a 200 HTML response with Declarative Shadow DOM", async () => {
  const response = await handler({ rawPath: "/", requestContext: { http: { method: "GET" } } });
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["content-type"], "text/html; charset=utf-8");
  assert.equal(
    response.body,
    '<!doctype html><html><body><h1>Lambda</h1><my-counter start="5"><template shadowrootmode="open"><p>count: 5</p></template></my-counter><my-card><template shadowrootmode="open"><style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>x</li><li>y</li></ul></template></my-card></body></html>',
  );
});
