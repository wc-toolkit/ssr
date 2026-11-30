import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startExampleServer, expectedCounter, expectedScript } from "./example-server.mjs";

const dir = fileURLToPath(new URL("../examples/tanstack-start/", import.meta.url));
let server;

before(async () => {
  if (!existsSync(`${dir}.output/server/index.mjs`)) {
    throw new Error("examples/tanstack-start is not built; run `pnpm build` first");
  }
  server = await startExampleServer({ cwd: dir, command: process.execPath, args: [".output/server/index.mjs"], port: 4710 });
});

after(() => {
  server?.stop();
});

test("the TanStack Start page is server-rendered through the request middleware", async () => {
  const response = await fetch(server.url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1>Home from TanStack Start<\/h1>/);
  assert.match(html, expectedCounter);
  assert.match(html, expectedScript);
});
