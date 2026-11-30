import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startExampleServer, expectedCounter, expectedScript } from "./example-server.mjs";

const dir = fileURLToPath(new URL("../examples/nuxt/", import.meta.url));
let server;

before(async () => {
  if (!existsSync(`${dir}.output/server/index.mjs`)) {
    throw new Error("examples/nuxt is not built; run `pnpm build` first");
  }
  server = await startExampleServer({ cwd: dir, command: process.execPath, args: [".output/server/index.mjs"], port: 4700 });
});

after(() => {
  server?.stop();
});

test("the Nuxt page is server-rendered through the render:response hook", async () => {
  const response = await fetch(server.url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1>Home from Nuxt<\/h1>/);
  assert.match(html, expectedCounter);
  assert.match(html, expectedScript);
});
