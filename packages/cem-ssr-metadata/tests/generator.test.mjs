import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { generateCem } from "@wc-toolkit/cem-generator";
import { ssrMetadataGeneratorPlugin } from "../dist/generator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tsConfigPath = path.resolve(__dirname, "fixtures/tsconfig.json");

// Formatting moves CSS across lines; the static styles are compared with their whitespace collapsed.
const collapse = (css) => css.replace(/\s+/g, " ").trim();

const output = path.join(mkdtempSync(path.join(tmpdir(), "ssr-manifest-")), "ssr-manifest.json");
const manifest = generateCem({ tsConfigPath, plugins: [ssrMetadataGeneratorPlugin({ output })] });
const declarations = new Map(
  manifest.modules.flatMap((module) =>
    module.declarations.map((declaration) => [declaration.name, { module: module.path, ...declaration }]),
  ),
);
const ssrByTag = new Map(Object.entries(JSON.parse(readFileSync(output, "utf8"))));
const ssrOf = (name) => ssrByTag.get(declarations.get(name)?.tagName);

test("the custom elements manifest carries no x-ssr", () => {
  const withSsr = [...declarations.values()].filter((declaration) => "x-ssr" in declaration);
  assert.equal(withSsr.length, 0);
});

test("vanilla component: minimal, with a declared dependency", () => {
  assert.deepEqual(ssrOf("MyCard"), {
    framework: "vanilla",
    domComplexity: "minimal",
    dependencies: ["my-child"],
    needsLightDomChildren: false,
    needsAncestorStack: false,
  });
  assert.equal(declarations.get("MyCard").tagName, "my-card");
});

test("a Vue element defined without a class gets a full-tier entry from its define call", () => {
  assert.deepEqual(ssrByTag.get("vue-counter"), {
    framework: "vanilla",
    domComplexity: "full",
    dependencies: ["my-child"],
    needsLightDomChildren: false,
    needsAncestorStack: false,
  });
});

test("lit component with nested elements and static styles, self-reference and unknown tags pruned", () => {
  const meta = ssrOf("MyParent");
  assert.equal(meta.framework, "lit");
  assert.equal(meta.domComplexity, "full");
  assert.deepEqual(meta.dependencies, ["my-child"]);
  assert.equal(collapse(meta.staticStyles), ":host { display: block; }");
});

test("vanilla component that needs the full DOM", () => {
  assert.equal(ssrOf("MyList").domComplexity, "full");
});

test("client-only component with an unguarded browser API", () => {
  assert.equal(ssrOf("MyChart").domComplexity, "client-only");
});

test("stubbed browser APIs are not client-only", () => {
  assert.equal(ssrOf("ObserverCard").domComplexity, "minimal");
});

test("fast component: framework, tag from define({ name }), and full DOM", () => {
  assert.equal(declarations.get("FastCounter").tagName, "fast-counter");
  assert.equal(ssrOf("FastCounter").framework, "fast");
  assert.equal(ssrOf("FastCounter").domComplexity, "full");
});

test("stencil component: tag and styles from the Component decorator", () => {
  assert.equal(declarations.get("StencilCounter").tagName, "stencil-counter");
  assert.equal(ssrOf("StencilCounter").framework, "stencil");
  assert.equal(collapse(ssrOf("StencilCounter").staticStyles), ":host { display: flex; }");
});

test("framework is inherited across files through a custom base", () => {
  assert.equal(ssrOf("ChildElement").framework, "lit");
  assert.equal(ssrOf("ChildElement").domComplexity, "full");
});

test("a component that reads ancestors is full tier, because the chain is built in the DOM", () => {
  assert.equal(ssrOf("AncestorReader").needsAncestorStack, true);
  assert.equal(ssrOf("AncestorReader").domComplexity, "full");
});

test("a declared slot flags light DOM children", () => {
  assert.equal(ssrOf("SlotHelper").needsLightDomChildren, true);
});

test("a library helper name alone does not flag light DOM children", () => {
  assert.equal(ssrOf("HelperOnly").needsLightDomChildren, false);
});

test("a browser API after an isServer early return is not client-only", () => {
  assert.notEqual(ssrOf("ServerGuarded").domComplexity, "client-only");
});

test("a feature test for the API itself is a guard", () => {
  assert.notEqual(ssrOf("FeatureGuarded").domComplexity, "client-only");
});

test("a positive !isServer guard is a guard", () => {
  assert.notEqual(ssrOf("PositiveServerGuard").domComplexity, "client-only");
});

test("classes that do not extend an element base get no entry", () => {
  assert.equal(ssrOf("NotAnElement"), undefined);
});

test("a subclass inherits its base's static styles across files", () => {
  assert.equal(collapse(ssrOf("StyledChild").staticStyles), ":host { display: block; }");
});

test("a subclass that declares its own static styles keeps them", () => {
  assert.equal(collapse(ssrOf("OverrideChild").staticStyles), ":host { display: inline; }");
});

test("a subclass inherits client-only use from its base across files", () => {
  assert.equal(ssrOf("ClientChild").domComplexity, "client-only");
});

test("@ssr JSDoc overrides the detected mode", () => {
  assert.equal(ssrOf("ManualClientOnly").domComplexity, "client-only");
  assert.equal(ssrOf("ManualFull").domComplexity, "full");
  assert.equal(ssrOf("ManualMinimal").domComplexity, "minimal");
});

test("an @ssr tag on a base class is inherited unless the subclass overrides it", () => {
  assert.equal(ssrOf("ManualChild").domComplexity, "client-only");
  assert.equal(ssrOf("ManualOverride").domComplexity, "full");
});

test("a subclass inherits ancestor reads from its base in the same file", () => {
  assert.equal(ssrOf("AncestorChild").needsAncestorStack, true);
  assert.equal(ssrOf("AncestorChild").domComplexity, "full");
});
