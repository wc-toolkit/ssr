import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const appDir = fileURLToPath(new URL("../examples/astro-app/", import.meta.url));
const astroBin = fileURLToPath(new URL("../examples/astro-app/node_modules/astro/astro.js", import.meta.url));
const run = promisify(execFile);

test("Astro static build renders the page through the middleware", { timeout: 120_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), "astro-static-"));
  try {
    await run(
      process.execPath,
      [astroBin, "build", "--config", "astro.static.config.mjs", "--outDir", outDir],
      { cwd: appDir },
    );
    const html = await readFile(join(outDir, "index.html"), "utf8");
    assert.match(
      html,
      /<astro-counter start="3"><template shadowrootmode="open"><p>count: 3<\/p><\/template><\/astro-counter>/,
    );
    assert.match(html, /<h1>Hello from Astro<\/h1>/);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
