import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startExampleServer, expectedCounter, expectedScript } from "./example-server.mjs";

const dir = fileURLToPath(new URL("../examples/nextjs/", import.meta.url));
let server;

before(async () => {
  if (!existsSync(`${dir}.next/BUILD_ID`)) {
    throw new Error("examples/nextjs is not built; run `pnpm build` first");
  }
  server = await startExampleServer({ cwd: dir, command: `${dir}node_modules/.bin/next`, args: ["start"], port: 4900 });
});

after(() => {
  server?.stop();
});

test("the Next.js route handler is server-rendered through createRequestHandler", async () => {
  const response = await fetch(server.url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1>Home from Next.js<\/h1>/);
  assert.match(html, expectedCounter);
  assert.match(html, expectedScript);
});
