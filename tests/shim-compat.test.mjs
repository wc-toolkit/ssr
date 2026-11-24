import { test } from "node:test";
import assert from "node:assert/strict";
import { cem, createTestSsr } from "./helpers.mjs";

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
    manifest: cem([{ kind: "class", name: "CompatWidget", tagName: "compat-widget", "x-ssr": { domComplexity: "full" } }]),
    components,
  });
  assert.equal(
    ssr.render("<compat-widget></compat-widget>"),
    '<compat-widget><template shadowrootmode="open"><p>ready en-US</p></template></compat-widget>',
  );
});
