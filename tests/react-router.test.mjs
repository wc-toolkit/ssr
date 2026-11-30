import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startExampleServer, expectedCounter, expectedScript } from "./example-server.mjs";

const dir = fileURLToPath(new URL("../examples/react-router/", import.meta.url));
let server;

before(async () => {
  if (!existsSync(`${dir}build/server/index.js`)) {
    throw new Error("examples/react-router is not built; run `pnpm build` first");
  }
  server = await startExampleServer({ cwd: dir, command: `${dir}node_modules/.bin/react-router-serve`, args: ["./build/server/index.js"], port: 4740 });
});

after(() => {
  server?.stop();
});

test("the React Router page is server-rendered through entry.server.tsx", async () => {
  const response = await fetch(server.url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1>Home from React Router<\/h1>/);
  assert.match(html, expectedCounter);
  assert.match(html, expectedScript);
});
