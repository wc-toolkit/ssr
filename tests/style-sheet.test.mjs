import { test } from "node:test";
import assert from "node:assert/strict";
import { ssrManifest, createTestSsr } from "./helpers.mjs";

const components = `
customElements.define("sheet-probe", class extends HTMLElement {
  connectedCallback() {
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = "<style>p { color: red; }</style><p>x</p>";
    const sheet = root.querySelector("style").sheet;
    const rule = sheet.cssRules[0];
    root.querySelector("p").textContent = [sheet.cssRules.length, rule.selectorText, rule.style.getPropertyValue("color"), rule.cssText].join("|");
  }
});
`;

test("full-tier style sheets expose parsed rules and declaration values", async () => {
  const ssr = await createTestSsr({
    manifest: ssrManifest([{ kind: "class", name: "SheetProbe", tagName: "sheet-probe", "x-ssr": { domComplexity: "full" } }]),
    components,
  });
  const html = ssr.render("<sheet-probe></sheet-probe>");
  assert.match(html, /<p>1\|p\|red\|p \{ color: red; \}<\/p>/);
});

test("style-sheet parsing preserves multiple rules and values containing delimiters", async () => {
  const components = `
  customElements.define("cssom-probe", class extends HTMLElement {
    connectedCallback() {
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = '<style>/* comment */ p { color: red !important; background-image: url("data:text/css;a:b"); } h1 { --Accent: blue; }</style><p>x</p>';
      const rules = root.querySelector("style").sheet.cssRules;
      const first = rules.item(0);
      const second = rules.item(1);
      root.querySelector("p").textContent = [rules.length, first.selectorText, first.style.getPropertyValue("background-image"), first.style.getPropertyPriority("color"), second.cssText, second.style.getPropertyValue("--Accent"), second.style.getPropertyValue("--accent")].join("|");
    }
  });`;
  const ssr = await createTestSsr({
    manifest: ssrManifest([{ kind: "class", name: "CssomProbe", tagName: "cssom-probe", "x-ssr": { domComplexity: "full" } }]),
    components,
  });

  assert.match(
    ssr.render("<cssom-probe></cssom-probe>"),
    /<p>2\|p\|url\("data:text\/css;a:b"\)\|important\|h1 \{ --Accent: blue; \}\|blue\|<\/p>/,
  );
});
