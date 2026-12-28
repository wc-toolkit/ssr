import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSsr } from "../packages/ssr/dist/index.js";
import { wasm } from "./helpers.mjs";

const dist = new URL("../examples/webpack-components/dist/", import.meta.url);

test("the webpack server build takes the isServer branch when rendered from its artifact", async () => {
  const ssr = await createSsr({ wasm, artifact: readFileSync(new URL("ssr-components.wcssr", dist)) });
  assert.match(ssr.render('<webpack-counter start="3"></webpack-counter>'), /Count: 3 \(rendered on the server\)/);
});

test("the webpack server build also renders from its bundle", async () => {
  const ssr = await createSsr({ wasm, components: readFileSync(new URL("ssr-components.js", dist), "utf8") });
  assert.match(ssr.render('<webpack-counter start="3"></webpack-counter>'), /rendered on the server/);
});
