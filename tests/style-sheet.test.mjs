import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr } from "./helpers.mjs";

const components = `
customElements.define("sheet-probe", class extends HTMLElement {
  connectedCallback() {
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = "<style>p { color: red; }</style><p>x</p>";
    const sheet = root.querySelector("style").sheet;
    root.querySelector("p").textContent = "rules: " + sheet.cssRules.length;
  }
});
`;

test("a full-tier component can read style.sheet, which is empty on the server", async () => {
  const ssr = await createTestSsr({
    manifest: ssrManifest([{ kind: "class", name: "SheetProbe", tagName: "sheet-probe", "x-ssr": { domComplexity: "full" } }]),
    components,
  });
  const html = ssr.render("<sheet-probe></sheet-probe>");
  assert.match(html, /<p>rules: 0<\/p>/);
});
