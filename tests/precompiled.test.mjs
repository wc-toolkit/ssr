import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSsr } from "../packages/wc-ssr/dist/index.js";
import { compileShimBytecode, SHIM_BYTECODE_FILES } from "../scripts/shim-bytecode.mjs";
import { wasm } from "./helpers.mjs";

const components = `customElements.define("pre-el", class extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: "open" }).innerHTML = "<p>pre</p>"; }
});`;

const manifest = { modules: [{ declarations: [{ tagName: "pre-el", "x-ssr": { domComplexity: "full" } }] }] };

test("the first render of a new instance does not compile the shim", async () => {
  const ssr = await createSsr({ wasm, manifest, components });
  const { profile } = ssr.renderProfiled("<pre-el></pre-el>");
  assert.equal(profile.stages["engine.bytecode_compile_shim"], undefined);
  assert.ok(profile.stages["engine.bytecode_compile_bundle"], "the bundle is still compiled at render time");
});

test("the embedded shim bytecode matches a fresh compile from the same wasm", async () => {
  const fresh = await compileShimBytecode(wasm);
  for (const [tier, file] of SHIM_BYTECODE_FILES.entries()) {
    const embedded = readFileSync(new URL(`../crates/wc-ssr-wasm/precompiled/${file}`, import.meta.url));
    assert.ok(embedded.length > 0, `${file} is embedded`);
    assert.ok(Buffer.from(fresh[tier]).equals(embedded), `${file} is up to date with the shim source`);
  }
});
