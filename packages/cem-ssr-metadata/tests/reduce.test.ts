import { describe, expect, it } from "vite-plus/test";
import { reduceManifest } from "../src/index.js";

describe("reduceManifest", () => {
  it("keeps only tagged declarations with x-ssr, and only tagName and x-ssr", () => {
    const reduced = reduceManifest({
      schemaVersion: "1.0.0",
      modules: [
        {
          path: "card.js",
          declarations: [
            {
              kind: "class",
              name: "Card",
              tagName: "my-card",
              description: "A card",
              attributes: [{ name: "size" }],
              "x-ssr": { framework: "lit", domComplexity: "full", dependencies: ["my-icon"], needsLightDomChildren: true, needsAncestorStack: false },
            },
            { kind: "function", name: "setBasePath" },
          ],
        },
        {
          path: "untagged.js",
          declarations: [{ kind: "class", name: "Helper", tagName: "my-helper" }],
        },
      ],
    });

    expect(reduced).toEqual({
      "my-card": {
        framework: "lit",
        domComplexity: "full",
        dependencies: ["my-icon"],
        needsLightDomChildren: true,
        needsAncestorStack: false,
      },
    });
  });

  it("returns an empty manifest when there is nothing to keep", () => {
    expect(reduceManifest({})).toEqual({});
  });
});
