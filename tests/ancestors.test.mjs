import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr } from "./helpers.mjs";

const components = `
class XOuter extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = "<slot></slot>";
  }
}
customElements.define("x-outer", XOuter);

class XHost extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = "<x-card></x-card>";
  }
}
customElements.define("x-host", XHost);

class XCard extends HTMLElement {
  connectedCallback() {
    const inOuter = this.closest("x-outer") ? "in-outer" : "no-outer";
    const theme = this.closest("[data-theme]")?.getAttribute("data-theme") ?? "none";
    const parent = this.parentElement ? this.parentElement.localName : "null";
    const chain = (this.ssrContext?.elements ?? [])
      .map((el) => el.tag + (el.attributes["data-theme"] ? "[" + el.attributes["data-theme"] + "]" : ""))
      .join(">");
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = "<p>" + [inOuter, "theme=" + theme, "parent=" + parent, "ctx=" + chain].join(" | ") + "</p>";
  }
}
customElements.define("x-card", XCard);
`;

const manifest = ssrManifest([
  { kind: "class", name: "XOuter", tagName: "x-outer", "x-ssr": {} },
  { kind: "class", name: "XHost", tagName: "x-host", "x-ssr": { dependencies: ["x-card"] } },
  { kind: "class", name: "XCard", tagName: "x-card", "x-ssr": { domComplexity: "full", needsAncestorStack: true } },
]);

const ssr = await createTestSsr({ manifest, components });

test("closest, parentElement, and the full ancestor context see real ancestors with their attributes", () => {
  const html = ssr.render('<section data-theme="dark"><x-outer><div><x-card></x-card></div></x-outer></section>');
  assert.match(
    html,
    /<p>in-outer \| theme=dark \| parent=div \| ctx=section\[dark\]&gt;x-outer&gt;div<\/p>|<p>in-outer \| theme=dark \| parent=div \| ctx=section\[dark\]>x-outer>div<\/p>/,
  );
});

test("the DOM ancestor chain stops at a shadow root, while ssrContext keeps the host chain", () => {
  const html = ssr.render('<section data-theme="light"><x-host></x-host></section>');
  assert.match(
    html,
    /<p>no-outer \| theme=none \| parent=body \| ctx=section\[light\]&gt;x-host|<p>no-outer \| theme=none \| parent=body \| ctx=section\[light\]>x-host/,
  );
});
