import { describe, expect, it } from "vite-plus/test";
import { create } from "@custom-elements-manifest/analyzer";
import ssrMetadataPlugin from "../src/index.js";
import { ts } from "./helpers.js";

function analyzeFiles(files: Record<string, string>) {
  const modules = Object.entries(files).map(([fileName, source]) =>
    ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true),
  );
  return create({ modules, plugins: [ssrMetadataPlugin()] });
}

function declarationsByTag(manifest: ReturnType<typeof create>) {
  const map = new Map<string, Record<string, unknown>>();
  for (const module of manifest.modules) {
    for (const declaration of module.declarations ?? []) {
      const tag = (declaration as { tagName?: string }).tagName;
      if (tag) map.set(tag, declaration as unknown as Record<string, unknown>);
    }
  }
  return map;
}

describe("cem-ssr-metadata", () => {
  it("attaches x-ssr to a custom element declaration", () => {
    const manifest = analyzeFiles({
      "card.js": `
        class MyCard extends HTMLElement {
          connectedCallback() { this.shadowRoot.innerHTML = "<p>hi</p>"; }
        }
        customElements.define("my-card", MyCard);`,
    });
    const card = declarationsByTag(manifest).get("my-card") as Record<string, unknown>;
    expect(card["x-ssr"]).toEqual({
      framework: "vanilla",
      domComplexity: "minimal",
      dependencies: [],
      needsLightDomChildren: false,
      needsAncestorStack: false,
    });
  });

  it("attaches metadata when customElements.define comes after the class", () => {
    const manifest = analyzeFiles({
      "a.js": `class A extends LitElement { render() { return html\`<b-thing></b-thing>\`; } }
        customElements.define("a-thing", A);`,
    });
    const declaration = declarationsByTag(manifest).get("a-thing") as Record<string, unknown>;
    expect(declaration["x-ssr"]).toMatchObject({
      framework: "lit",
      domComplexity: "full",
      dependencies: [],
    });
  });

  it("leaves classes that are not custom elements without x-ssr", () => {
    const manifest = analyzeFiles({ "util.js": "export class Helper {}" });
    const helper = manifest.modules[0].declarations?.find((d) => d.name === "Helper") as Record<
      string,
      unknown
    >;
    expect(helper["x-ssr"]).toBeUndefined();
  });

  it("prunes dependencies to tags defined in the manifest, and keeps self references out", () => {
    const manifest = analyzeFiles({
      "parent.js": `
        class Parent extends LitElement {
          render() { return html\`<my-child></my-child><sl-button></sl-button><my-parent></my-parent>\`; }
        }
        customElements.define("my-parent", Parent);`,
      "child.js": `
        class Child extends HTMLElement {}
        customElements.define("my-child", Child);`,
    });
    const parent = declarationsByTag(manifest).get("my-parent") as Record<string, unknown>;
    expect((parent["x-ssr"] as { dependencies: string[] }).dependencies).toEqual(["my-child"]);
  });

  it("reads the tag from a FAST Class.define({ name }) call", () => {
    const manifest = analyzeFiles({
      "counter.js": `
        export class FastCounter extends FASTElement {
          constructor() { super(); this.start = 0; }
        }
        FastCounter.define({ name: "fast-counter", template: html\`<p>count: \${(x) => x.start}</p>\` });`,
    });
    const declaration = declarationsByTag(manifest).get("fast-counter") as Record<string, unknown>;
    expect(declaration["x-ssr"]).toMatchObject({
      framework: "fast",
      domComplexity: "full",
      dependencies: [],
    });
  });

  it("reads the tag from a Stencil @Component({ tag }) decorator", () => {
    const manifest = analyzeFiles({
      "stencil-counter.tsx": `
        import { Component, Prop, h } from "@stencil/core";
        @Component({ tag: "stencil-counter", shadow: true })
        export class StencilCounter {
          @Prop() start: number = 0;
          render() { return <p>count: {this.start}</p>; }
        }`,
    });
    const declaration = declarationsByTag(manifest).get("stencil-counter") as Record<
      string,
      unknown
    >;
    expect(declaration["x-ssr"]).toMatchObject({ framework: "stencil", domComplexity: "full" });
  });

  it("ignores FAST define calls whose class is not in the module", () => {
    const manifest = analyzeFiles({ "other.js": `Unrelated.define({ name: "x-other" });` });
    expect(declarationsByTag(manifest).get("x-other")).toBeUndefined();
  });

  it("sets needsLightDomChildren when the component declares a slot", () => {
    const manifest = analyzeFiles({
      "panel.js": `
        /**
         * @slot footer - The panel footer.
         */
        class Panel extends HTMLElement {
          render() { return this.hasDefaultSlot(); }
        }
        customElements.define("x-panel", Panel);`,
    });
    const declaration = declarationsByTag(manifest).get("x-panel") as Record<string, unknown>;
    expect(declaration.slots).toHaveLength(1);
    expect(declaration["x-ssr"]).toMatchObject({ needsLightDomChildren: true });
  });

  it("is safe with no custom elements in the manifest", () => {
    const manifest = analyzeFiles({ "empty.js": "export const x = 1;" });
    const declarations = (manifest.modules[0].declarations ?? []) as Record<string, unknown>[];
    expect(declarations.every((declaration) => declaration["x-ssr"] === undefined)).toBe(true);
  });
});
