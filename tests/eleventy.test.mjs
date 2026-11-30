import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expectedCounter, expectedScript } from "./example-server.mjs";

const dir = fileURLToPath(new URL("../examples/eleventy/", import.meta.url));

test("the Eleventy page is rendered at build time with Declarative Shadow DOM", () => {
  if (!existsSync(`${dir}_site/index.html`)) {
    throw new Error("examples/eleventy is not built; run `pnpm build` first");
  }
  const html = readFileSync(`${dir}_site/index.html`, "utf8");
  assert.match(html, /<h1>Home from Eleventy<\/h1>/);
  assert.match(html, expectedCounter);
  assert.match(html, expectedScript);
  assert.equal(existsSync(`${dir}_site/components.js`), true);
});
