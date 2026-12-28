import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { create } from "@custom-elements-manifest/analyzer";
import { ssrMetadataAnalyzerPlugin } from "../src/index.js";
import { ts } from "./helpers.js";

function analyzeFiles(files: Record<string, string>) {
  const output = join(mkdtempSync(join(tmpdir(), "ssr-manifest-")), "ssr-manifest.json");
  const modules = Object.entries(files).map(([fileName, source]) =>
    ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true),
  );
  const manifest = create({ modules, plugins: [ssrMetadataAnalyzerPlugin({ output })] });
  const reduced = JSON.parse(readFileSync(output, "utf8")) as Record<string, Record<string, unknown>>;
  const ssr = new Map<string, Record<string, unknown>>(Object.entries(reduced));
  return { manifest, ssr };
}

describe("cem-ssr-metadata", () => {
  it("writes x-ssr for a custom element to the SSR manifest", () => {
    const { ssr } = analyzeFiles({
      "card.js": `
        class MyCard extends HTMLElement {
          connectedCallback() { this.shadowRoot.innerHTML = "<p>hi</p>"; }
        }
        customElements.define("my-card", MyCard);`,
    });
    expect(ssr.get("my-card")).toEqual({
      framework: "vanilla",
      domComplexity: "minimal",
      dependencies: [],
      needsLightDomChildren: false,
      needsAncestorStack: false,
    });
  });

  it("classifies a class that imports a full-DOM framework as full", () => {
    const { ssr } = analyzeFiles({
      "counter.js": `
        import { render, h } from "preact";
        class PreactCounter extends HTMLElement {
          connectedCallback() { render(h("p", null, "hi"), this); }
        }
        customElements.define("preact-counter", PreactCounter);`,
    });
    expect(ssr.get("preact-counter")).toMatchObject({ domComplexity: "full" });
  });

  it("leaves x-ssr out of the custom elements manifest", () => {
    const { manifest } = analyzeFiles({
      "card.js": `
        class MyCard extends HTMLElement {}
        customElements.define("my-card", MyCard);`,
    });
    const declarations = manifest.modules.flatMap((module) => module.declarations ?? []);
    expect(declarations.some((declaration) => "x-ssr" in declaration)).toBe(false);
  });

  it("writes metadata when customElements.define comes after the class", () => {
    const { ssr } = analyzeFiles({
      "a.js": `class A extends LitElement { render() { return html\`<b-thing></b-thing>\`; } }
        customElements.define("a-thing", A);`,
    });
    expect(ssr.get("a-thing")).toMatchObject({
      framework: "lit",
      domComplexity: "full",
      dependencies: [],
    });
  });

  it("writes no entry for classes that are not custom elements", () => {
    const { ssr } = analyzeFiles({ "util.js": "export class Helper {}" });
    expect(ssr.size).toBe(0);
  });

  it("prunes dependencies to tags defined in the manifest, and keeps self references out", () => {
    const { ssr } = analyzeFiles({
      "parent.js": `
        class Parent extends LitElement {
          render() { return html\`<my-child></my-child><sl-button></sl-button><my-parent></my-parent>\`; }
        }
        customElements.define("my-parent", Parent);`,
      "child.js": `
        class Child extends HTMLElement {}
        customElements.define("my-child", Child);`,
    });
    expect((ssr.get("my-parent") as { dependencies: string[] }).dependencies).toEqual(["my-child"]);
  });

  it("reads the tag from a FAST Class.define({ name }) call", () => {
    const { ssr } = analyzeFiles({
      "counter.js": `
        export class FastCounter extends FASTElement {
          constructor() { super(); this.start = 0; }
        }
        FastCounter.define({ name: "fast-counter", template: html\`<p>count: \${(x) => x.start}</p>\` });`,
    });
    expect(ssr.get("fast-counter")).toMatchObject({
      framework: "fast",
      domComplexity: "full",
      dependencies: [],
    });
  });

  it("reads the tag from a Stencil @Component({ tag }) decorator", () => {
    const { ssr } = analyzeFiles({
      "stencil-counter.tsx": `
        import { Component, Prop, h } from "@stencil/core";
        @Component({ tag: "stencil-counter", shadow: true })
        export class StencilCounter {
          @Prop() start: number = 0;
          render() { return <p>count: {this.start}</p>; }
        }`,
    });
    expect(ssr.get("stencil-counter")).toMatchObject({ framework: "stencil", domComplexity: "full" });
  });

  it("ignores FAST define calls whose class is not in the module", () => {
    const { ssr } = analyzeFiles({ "other.js": `Unrelated.define({ name: "x-other" });` });
    expect(ssr.get("x-other")).toBeUndefined();
  });

  it("sets needsLightDomChildren when the component declares a slot", () => {
    const { manifest, ssr } = analyzeFiles({
      "panel.js": `
        /**
         * @slot footer - The panel footer.
         */
        class Panel extends HTMLElement {
          render() { return this.hasDefaultSlot(); }
        }
        customElements.define("x-panel", Panel);`,
    });
    const declaration = manifest.modules[0].declarations?.find((d) => d.name === "Panel") as { slots?: unknown[] };
    expect(declaration.slots).toHaveLength(1);
    expect(ssr.get("x-panel")).toMatchObject({ needsLightDomChildren: true });
  });

  it("writes an empty SSR manifest when there are no custom elements", () => {
    const { ssr } = analyzeFiles({ "empty.js": "export const x = 1;" });
    expect(ssr.size).toBe(0);
  });
});
