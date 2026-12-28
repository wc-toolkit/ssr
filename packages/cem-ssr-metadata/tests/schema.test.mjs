import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schema = JSON.parse(readFileSync(new URL("../schema/ssr-manifest.schema.json", import.meta.url), "utf8"));
const element = schema.$defs.element;
const example = {
  "my-card": { framework: "vanilla", domComplexity: "minimal", dependencies: ["my-child"], needsLightDomChildren: false, needsAncestorStack: false },
  "my-lit": { framework: "lit", domComplexity: "full", dependencies: [], needsLightDomChildren: true, needsAncestorStack: false, staticStyles: ":host { display: block; }" },
};

test("the schema's enums match the metadata types", () => {
  assert.deepEqual(element.properties.framework.enum, ["lit", "fast", "stencil", "vanilla"]);
  assert.deepEqual(element.properties.domComplexity.enum, ["minimal", "full", "client-only"]);
});

test("every entry in a manifest has the required fields, and no others", () => {
  for (const [tag, entry] of Object.entries(example)) {
    assert.match(tag, new RegExp(schema.propertyNames.pattern));
    for (const key of element.required) assert.ok(key in entry, `${tag} is missing ${key}`);
    for (const key of Object.keys(entry)) assert.ok(key in element.properties, `${tag} has unknown field ${key}`);
    assert.ok(element.properties.framework.enum.includes(entry.framework), `${tag} framework`);
    assert.ok(element.properties.domComplexity.enum.includes(entry.domComplexity), `${tag} domComplexity`);
  }
});
