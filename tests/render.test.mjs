import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const wasm = fileURLToPath(new URL("target/wasm32-wasip1/release/wc-ssr-wasm.wasm", root));
const components = readFileSync(new URL("examples/components.js", root), "utf8");

function render(tag, attributes, props) {
  const args = [fileURLToPath(new URL("scripts/run.mjs", root)), wasm, tag];
  if (attributes !== undefined) args.push(JSON.stringify(attributes));
  if (props !== undefined) args.push(JSON.stringify(props));
  return spawnSync(process.execPath, ["--no-warnings", ...args], { input: components, encoding: "utf8" });
}

test("renders a Vanilla element's shadow root from attributes", () => {
  const result = render("my-counter", { start: "3" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "<p>count: 3</p>");
});

test("hydrates complex props and emits adopted stylesheets", () => {
  const result = render("my-card", {}, { items: ["a", "b"] });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout.trim(),
    '<style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>a</li><li>b</li></ul>',
  );
});

test("fails with a message for an undefined element", () => {
  const result = render("not-defined");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /<not-defined> is not defined/);
});
