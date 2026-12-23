import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr, readExample } from "./helpers.mjs";

// Lit computes a class's styles in finalize(), which browsers trigger when define() reads
// observedAttributes. Without that read, only the base class's styles were emitted.
test("every static style sheet of a Lit component reaches the server output", async () => {
  const ssr = await createTestSsr({
    manifest: ssrManifest([{ kind: "class", name: "LitStyled", tagName: "lit-styled", "x-ssr": { domComplexity: "full" } }]),
    components: readExample("examples/lit/dist/styled.js"),
  });
  const html = ssr.render("<lit-styled></lit-styled>");
  assert.equal((html.match(/<style>/g) ?? []).length, 2);
  assert.match(html, /<style>\s*p \{\s*color: red;\s*\}\s*<\/style>/);
  assert.match(html, /<style>\s*span \{\s*font-weight: bold;\s*\}\s*<\/style>/);
});
