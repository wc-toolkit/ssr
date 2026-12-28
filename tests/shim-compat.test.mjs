import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr } from "./helpers.mjs";

// Regression coverage for browser APIs that the full shim must accept during a render:
// event dispatch from firstUpdated, form-associated internals, and load-time globals.
const components = `
class CompatWidget extends HTMLElement {
  constructor() {
    super();
    this.internals = this.attachInternals();
    this.internals.states.add("compat");
  }
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = "<p>" + new Event("ready").type + " " + navigator.language + "</p>";
    this.dispatchEvent(new CustomEvent("ready", { bubbles: true }));
  }
}
customElements.define("compat-widget", CompatWidget);
`;

test("a component can emit events, use attachInternals, and read navigator during a render", async () => {
  const ssr = await createTestSsr({
    manifest: ssrManifest([
      { kind: "class", name: "CompatWidget", tagName: "compat-widget", "x-ssr": { domComplexity: "full" } },
    ]),
    components,
  });
  assert.equal(
    ssr.render("<compat-widget></compat-widget>"),
    '<compat-widget><template shadowrootmode="open"><p>ready en-US</p></template></compat-widget>',
  );
});

// Lit clones its template contents with importNode. A cloned element keeps its attributes but
// must still report observed ones, so the component's property reflects the markup.
const cloneComponents = `
class CloneChild extends HTMLElement {
  static get observedAttributes() { return ["mode"]; }
  constructor() { super(); this.mode = "default"; }
  attributeChangedCallback(name, _old, value) { if (name === "mode") this.mode = value; }
}
customElements.define("clone-child", CloneChild);

class CloneParent extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    const template = document.createElement("template");
    template.innerHTML = '<clone-child mode="plain"></clone-child>';
    this.shadowRoot.appendChild(document.importNode(template.content, true));
    const out = document.createElement("p");
    out.textContent = this.shadowRoot.querySelector("clone-child").mode;
    this.shadowRoot.appendChild(out);
  }
}
customElements.define("clone-parent", CloneParent);
`;

test("an observed attribute on a template clone reaches the component", async () => {
  const ssr = await createTestSsr({
    manifest: ssrManifest([
      { kind: "class", name: "CloneChild", tagName: "clone-child", "x-ssr": { domComplexity: "full" } },
      { kind: "class", name: "CloneParent", tagName: "clone-parent", "x-ssr": { domComplexity: "full" } },
    ]),
    components: cloneComponents,
  });
  assert.match(ssr.render("<clone-parent></clone-parent>"), /<p>plain<\/p>/);
});

// Components commonly construct observers during connection for progressive enhancement.
// The observers must accept calls without firing callbacks during a server render.
const observerComponents = `
class ObserverWidget extends HTMLElement {
  connectedCallback() {
    const resize = new ResizeObserver(() => { throw new Error("ResizeObserver callback ran"); });
    const intersection = new IntersectionObserver(() => { throw new Error("IntersectionObserver callback ran"); });
    resize.observe(this);
    resize.unobserve(this);
    resize.takeRecords();
    resize.disconnect();
    intersection.observe(this);
    intersection.unobserve(this);
    intersection.takeRecords();
    intersection.disconnect();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = "<p>observed</p>";
  }
}
customElements.define("observer-widget", ObserverWidget);
`;

for (const tier of ["minimal", "full"]) {
  test(`${tier} tier: ResizeObserver and IntersectionObserver are no-op stubs`, async () => {
    const ssr = await createTestSsr({
      manifest: ssrManifest([
        { kind: "class", name: "ObserverWidget", tagName: "observer-widget", "x-ssr": { domComplexity: tier } },
      ]),
      components: observerComponents,
    });
    assert.equal(
      ssr.render("<observer-widget></observer-widget>"),
      '<observer-widget><template shadowrootmode="open"><p>observed</p></template></observer-widget>',
    );
  });
}
