import { describe, expect, it } from "vite-plus/test";
import { analyzeClass } from "../src/rules.js";
import { analyzerHost } from "../src/analyzer.js";

import { parseClass, ts } from "./helpers.js";

const analyze = (source: string) => analyzeClass(analyzerHost(ts), parseClass(source));

describe("framework detection", () => {
  it("detects vanilla from HTMLElement", () => {
    expect(analyze("class A extends HTMLElement {}").framework).toBe("vanilla");
  });

  it("detects lit from LitElement", () => {
    expect(analyze("class A extends LitElement {}").framework).toBe("lit");
  });

  it("detects fast from FASTElement", () => {
    expect(analyze("class A extends FASTElement {}").framework).toBe("fast");
  });

  it("detects stencil from a Component decorator imported from @stencil/core", () => {
    const source = `import { Component, h } from "@stencil/core";
@Component({ tag: "x-a", shadow: true })
export class A {}`;
    expect(analyze(source).framework).toBe("stencil");
  });

  it("ignores a Component decorator that is not from @stencil/core", () => {
    const source = `import { Component } from "@angular/core";
@Component({ selector: "x-a" })
export class A {}`;
    expect(analyze(source).framework).toBe("vanilla");
  });
});

describe("the four required cases", () => {
  it("vanilla component with declarative markup", () => {
    const metadata = analyze(`
      class MyCard extends HTMLElement {
        connectedCallback() {
          this.attachShadow({ mode: "open" });
          this.shadowRoot.innerHTML = \`<ul><li>\${this.getAttribute("x")}</li></ul>\`;
        }
      }`);
    expect(metadata).toEqual({
      framework: "vanilla",
      domComplexity: "minimal",
      dependencies: [],
      needsLightDomChildren: false,
      needsAncestorStack: false,
    });
  });

  it("lit component with nested custom elements and static styles", () => {
    const metadata = analyze(`
      class MyParent extends LitElement {
        static styles = css\`:host { display: block; }\`;
        render() {
          return html\`<my-child></my-child><sl-button>ok</sl-button><my-parent></my-parent>\`;
        }
      }`);
    expect(metadata.framework).toBe("lit");
    expect(metadata.domComplexity).toBe("full");
    expect(metadata.dependencies).toEqual(["my-child", "my-parent", "sl-button"]);
    expect(metadata.staticStyles).toBe(":host { display: block; }");
  });

  it("vanilla component that needs the full DOM", () => {
    const metadata = analyze(`
      class MyList extends HTMLElement {
        connectedCallback() {
          const item = document.createElement("li");
          this.shadowRoot.querySelector("ul").appendChild(item);
        }
      }`);
    expect(metadata.domComplexity).toBe("full");
    expect(metadata.framework).toBe("vanilla");
  });

  it("client-only component that uses an unguarded browser API", () => {
    const metadata = analyze(`
      class MyChart extends HTMLElement {
        connectedCallback() {
          this.canvas.getContext("2d");
        }
      }`);
    expect(metadata.domComplexity).toBe("client-only");
  });

  it("does not mark stubbed browser APIs as client-only", () => {
    const metadata = analyze(`
      class ObserverCard extends HTMLElement {
        connectedCallback() {
          new ResizeObserver(() => {}).observe(this);
          new IntersectionObserver(() => {}).observe(this);
          localStorage.getItem("theme");
          sessionStorage.setItem("theme", "dark");
          requestAnimationFrame(() => {});
          cancelAnimationFrame(1);
        }
      }`);
    expect(metadata.domComplexity).toBe("minimal");
    expect(
      analyze("class A extends LitElement { connectedCallback() { new ResizeObserver(() => {}); } }").domComplexity,
    ).toBe("full");
  });
});

describe("domComplexity rules", () => {
  it("treats a browser API inside a typeof window guard as not client-only", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        connectedCallback() {
          if (typeof window !== 'undefined') {
            this.canvas.getContext("2d");
          }
        }
      }`);
    expect(metadata.domComplexity).toBe("minimal");
  });

  it("treats a browser API after a typeof window early return as guarded", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        connectedCallback() {
          if (typeof window === 'undefined') return;
          this.canvas.getContext("2d");
        }
      }`);
    expect(metadata.domComplexity).toBe("minimal");
  });

  it("treats a browser API after an isServer early return as guarded", () => {
    const metadata = analyze(`
      class A extends LitElement {
        connectedCallback() {
          if (isServer) return;
          this.canvas.getContext("2d");
        }
      }`);
    expect(metadata.domComplexity).toBe("full");
  });

  it("treats a feature test for the API itself as a guard, not a use", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        connectedCallback() {
          this.context = typeof getContext !== "undefined" ? this.canvas.getContext("2d") : null;
        }
      }`);
    expect(metadata.domComplexity).toBe("minimal");
  });

  it("treats a positive !isServer check as a guard", () => {
    const metadata = analyze(`
      class A extends LitElement {
        connectedCallback() {
          if (!isServer) { this.canvas.getContext("2d"); }
        }
      }`);
    expect(metadata.domComplexity).toBe("full");
  });

  it("ignores browser APIs outside the lifecycle methods", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        onClick() { localStorage.setItem("x", "y"); }
      }`);
    expect(metadata.domComplexity).toBe("minimal");
  });

  it("classifies a parentElement reader as full, because the ancestor chain lives in the DOM", () => {
    const metadata = analyze("class A extends HTMLElement { render() { return this.parentElement; } }");
    expect(metadata.needsAncestorStack).toBe(true);
    expect(metadata.domComplexity).toBe("full");
  });

  it("classifies client-only over full when both appear", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        connectedCallback() {
          document.createElement("div");
          this.canvas.getContext("2d");
        }
      }`);
    expect(metadata.domComplexity).toBe("client-only");
  });

  it("keeps lit, fast, and stencil at full even with declarative markup", () => {
    expect(analyze("class A extends LitElement { render() { return html`<p>x</p>`; } }").domComplexity).toBe("full");
    expect(analyze("class A extends FASTElement {}").domComplexity).toBe("full");
  });
});

describe("@ssr JSDoc override", () => {
  it("forces client-only, full, or minimal on a class", () => {
    expect(
      analyze(`
        /** @ssr client-only */
        class A extends HTMLElement {
          connectedCallback() { this.attachShadow({ mode: "open" }); }
        }`).domComplexity,
    ).toBe("client-only");
    expect(
      analyze(`
        /** @ssr full */
        class A extends HTMLElement {
          connectedCallback() { this.attachShadow({ mode: "open" }); }
        }`).domComplexity,
    ).toBe("full");
    expect(
      analyze(`
        /** @ssr minimal */
        class A extends LitElement {}`).domComplexity,
    ).toBe("minimal");
  });

  it("ignores an unknown mode and allows trailing explanation text", () => {
    expect(
      analyze(`
        /** @ssr unknown */
        class A extends HTMLElement {}`).domComplexity,
    ).toBe("minimal");
    expect(
      analyze(`
        /** @ssr client-only needs canvas for layout */
        class A extends HTMLElement {}`).domComplexity,
    ).toBe("client-only");
  });
});

describe("dependencies", () => {
  it("collects tags from html tagged templates, createElement, and innerHTML", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        connectedCallback() {
          this.innerHTML = \`<x-one></x-one>\`;
          document.createElement("x-two");
          document.createElement("div");
        }
        render() { return html\`<x-three></x-three>\`; }
      }`);
    expect(metadata.dependencies).toEqual(["x-one", "x-three", "x-two"]);
  });

  it("deduplicates and excludes the component's own tag", () => {
    const cls = parseClass(`
      class A extends LitElement {
        render() { return html\`<x-a></x-a><x-b></x-b><x-b></x-b>\`; }
      }`);
    const metadata = analyzeClass(analyzerHost(ts), cls);
    expect(metadata.dependencies).toEqual(["x-a", "x-b"]);
  });
});

describe("light DOM and ancestor stack", () => {
  it("flags this.children and assignedElements as light DOM use", () => {
    expect(
      analyze("class A extends HTMLElement { connectedCallback() { this.children; } }").needsLightDomChildren,
    ).toBe(true);
    expect(
      analyze("class A extends HTMLElement { render() { this.slot.assignedElements(); } }").needsLightDomChildren,
    ).toBe(true);
  });

  it("flags a standard child read made from a template helper, not a lifecycle method", () => {
    const metadata = analyze(`
      class A extends HTMLElement {
        protected contentTemplate() { return this.childNodes.length > 0 ? "yes" : "no"; }
        render() { return this.contentTemplate(); }
      }`);
    expect(metadata.needsLightDomChildren).toBe(true);
  });

  it("does not flag library-specific helper names; declared slots are the signal for those", () => {
    expect(
      analyze("class A extends LitElement { render() { return this.hasDefaultSlot() ? 'y' : 'n'; } }")
        .needsLightDomChildren,
    ).toBe(false);
  });

  it("does not flag light DOM for a shadow root query", () => {
    expect(
      analyze("class A extends HTMLElement { connectedCallback() { this.shadowRoot.querySelector('p'); } }")
        .needsLightDomChildren,
    ).toBe(false);
  });

  it("flags this.closest, this.parentElement and @consume as ancestor use", () => {
    expect(
      analyze("class A extends HTMLElement { connectedCallback() { this.closest('x'); } }").needsAncestorStack,
    ).toBe(true);
    expect(analyze("class A extends HTMLElement { render() { return this.parentElement; } }").needsAncestorStack).toBe(
      true,
    );
    const source = `class A extends LitElement { @consume({ context: ctx }) theme; }`;
    expect(analyze(source).needsAncestorStack).toBe(true);
  });
});

describe("staticStyles", () => {
  it("extracts a FAST static styles css template", () => {
    expect(analyze("class A extends FASTElement { static styles = css`p { color: red; }`; }").staticStyles).toBe(
      "p { color: red; }",
    );
  });

  it("joins a css array", () => {
    const metadata = analyze("class A extends LitElement { static styles = [css`a{}`, css`b{}`]; }");
    expect(metadata.staticStyles).toBe("a{}\nb{}");
  });

  it("omits styles that contain substitutions", () => {
    const metadata = analyze("class A extends LitElement { static styles = css`p { color: ${c}; }`; }");
    expect(metadata.staticStyles).toBeUndefined();
  });

  it("extracts Stencil styles from the Component decorator", () => {
    const source = `import { Component } from "@stencil/core";
@Component({ tag: "x-a", styles: \`:host { display: flex; }\` })
export class A {}`;
    expect(analyze(source).staticStyles).toBe(":host { display: flex; }");
  });
});
