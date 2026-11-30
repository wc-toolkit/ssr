import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startExampleServer, expectedCounter, expectedScript } from "./example-server.mjs";

const dir = fileURLToPath(new URL("../examples/analog/", import.meta.url));
let server;

before(async () => {
  if (!existsSync(`${dir}dist/server/main.js`)) {
    throw new Error("examples/analog is not built; run `pnpm build` first");
  }
  server = await startExampleServer({ cwd: dir, command: process.execPath, args: ["serve.mjs"], port: 4730 });
});

after(() => {
  server?.stop();
});

test("the Analog page is server-rendered through the custom server entry", async () => {
  const response = await fetch(server.url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1>Home from Analog<\/h1>/);
  assert.match(html, expectedCounter);
  assert.match(html, expectedScript);
});
