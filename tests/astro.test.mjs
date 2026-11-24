import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const appDir = fileURLToPath(new URL("../examples/astro-app/", import.meta.url));
const port = 4400 + Math.floor(Math.random() * 500);
let server;

before(async () => {
  if (!existsSync(`${appDir}dist/server/entry.mjs`)) {
    throw new Error("examples/astro-app is not built; run `pnpm build` first");
  }
  server = spawn(process.execPath, ["dist/server/entry.mjs"], {
    cwd: appDir,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: "ignore",
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Astro server did not start");
});

after(() => {
  server?.kill();
});

test("Astro page is rendered through the middleware with Declarative Shadow DOM", async () => {
  const response = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(
    html,
    /<astro-counter start="3"><template shadowrootmode="open"><p>count: 3<\/p><\/template><\/astro-counter>/,
  );
  assert.match(html, /<h1>Hello from Astro<\/h1>/);
});
