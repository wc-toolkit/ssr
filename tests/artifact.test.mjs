import { test } from "node:test";
import assert from "node:assert/strict";
import { compileComponents, createSsr, SsrError } from "../packages/wc-ssr/dist/index.js";
import { readExample, wasm } from "./helpers.mjs";

const components = readExample("examples/components.js");
const manifest = { modules: [{ declarations: [{ tagName: "my-counter", "x-ssr": {} }] }] };
const page = '<my-counter start="3"></my-counter><my-counter></my-counter>';

const boom = `customElements.define("boom-artifact", class extends HTMLElement {
  connectedCallback() { throw new Error("boom in connectedCallback"); }
});`;

test("an artifact renders the same output as the source", async () => {
  const artifact = await compileComponents({ wasm, components });
  const fromSource = await createSsr({ wasm, manifest, components });
  const fromArtifact = await createSsr({ wasm, manifest, artifact });
  assert.equal(fromArtifact.render(page), fromSource.render(page));
});

test("the first render of an artifact does not compile the bundle", async () => {
  const artifact = await compileComponents({ wasm, components });
  const ssr = await createSsr({ wasm, manifest, artifact });
  const { profile } = ssr.renderProfiled(page);
  assert.equal(profile.stages["engine.bytecode_compile_bundle"], undefined);
  assert.ok(profile.stages["engine.load_bundle"], "the bundle is still loaded and evaluated");
});

test("a component error surfaces with the same message from an artifact", async () => {
  const bundle = `${components}\n${boom}`;
  const artifact = await compileComponents({ wasm, components: bundle });
  const fromSource = await createSsr({ wasm, components: bundle });
  const fromArtifact = await createSsr({ wasm, artifact });
  const message = (ssr) => {
    try {
      ssr.render("<boom-artifact></boom-artifact>");
    } catch (error) {
      return error.message;
    }
    return "no error";
  };
  assert.equal(message(fromArtifact), message(fromSource));
  assert.equal(message(fromArtifact), "boom in connectedCallback");
});

test("a bundle that fails to compile is reported by compileComponents", async () => {
  await assert.rejects(
    compileComponents({ wasm, components: "const = ;" }),
    (error) => error instanceof SsrError && /failed to compile/.test(error.message),
  );
});

test("an artifact from a different wasm build is rejected", async () => {
  const artifact = await compileComponents({ wasm, components });
  const tampered = artifact.slice();
  tampered[12] ^= 0xff;
  await assert.rejects(
    createSsr({ wasm, artifact: tampered }),
    (error) => error instanceof SsrError && /built by a different wc-ssr build/.test(error.message),
  );
});

test("bytes that are not an artifact are rejected", async () => {
  await assert.rejects(
    createSsr({ wasm, artifact: new Uint8Array([1, 2, 3]) }),
    (error) => error instanceof SsrError && /not a wc-ssr artifact/.test(error.message),
  );
});

test("an artifact with an unknown format version is rejected", async () => {
  const artifact = await compileComponents({ wasm, components });
  const future = artifact.slice();
  future[8] = 99;
  await assert.rejects(
    createSsr({ wasm, artifact: future }),
    (error) => error instanceof SsrError && /format version 99 is not supported/.test(error.message),
  );
});

test("createSsr needs exactly one of components and artifact", async () => {
  const artifact = await compileComponents({ wasm, components });
  await assert.rejects(createSsr({ wasm }), /`components` .* or `artifact` is required/);
  await assert.rejects(createSsr({ wasm, components, artifact }), /not both/);
});
