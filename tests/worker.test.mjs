import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const workerDir = fileURLToPath(new URL("../examples/worker/", import.meta.url));
const port = 8800 + Math.floor(Math.random() * 500);
let wrangler;

before(async () => {
  if (!existsSync(`${workerDir}src/components.txt`) || !existsSync(`${workerDir}src/wc_ssr_wasm.wasm`)) {
    throw new Error("examples/worker is not built; run `pnpm build` first");
  }
  wrangler = spawn(`${workerDir}node_modules/.bin/wrangler`, ["dev", "--local", "--port", String(port)], {
    cwd: workerDir,
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: "ignore",
    detached: true,
  });
  for (let attempt = 0; attempt < 300; attempt++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("wrangler dev did not start");
});

after(() => {
  if (wrangler?.pid) {
    try {
      process.kill(-wrangler.pid, "SIGTERM");
    } catch {
      // already exited
    }
  }
});

test("the worker renders the page on workerd with Declarative Shadow DOM", async () => {
  const response = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  assert.equal(
    await response.text(),
    '<!doctype html><html><body><h1>Edge</h1><my-counter start="5"><template shadowrootmode="open"><p>count: 5</p></template></my-counter><my-card><template shadowrootmode="open"><style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>x</li><li>y</li></ul></template></my-card></body></html>',
  );
});

test("the worker returns 404 for other paths", async () => {
  const response = await fetch(`http://127.0.0.1:${port}/missing`);
  assert.equal(response.status, 404);
});
