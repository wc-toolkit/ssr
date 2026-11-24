import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { createSsr } from "../../packages/wc-ssr-host/dist/index.js";

// Read-only integration probe. Bundles are kept in memory; neither library is
// built or changed. Override these paths if the checkouts are elsewhere.
const charm = process.env.CHARM_CORE ?? "/Users/burtonsmith/Projects/charm-ux/core";
const webawesome = process.env.WEBAWESOME ?? "/Users/burtonsmith/Projects/webawesome/packages/webawesome";
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const wasm = readFileSync(new URL("../../target/wasm32-wasip1/release/wc_ssr_wasm.wasm", import.meta.url));

const cases = [
  {
    name: "Charm UX",
    tag: "ch-card",
    root: charm,
    manifest: `${charm}/packages/core/custom-elements.json`,
    entry: `${charm}/packages/core/dist/components/card/index.js`, // registers through its scope
  },
  {
    name: "Web Awesome",
    tag: "wa-card",
    root: webawesome,
    manifest: `${webawesome}/custom-elements.json`,
    entry: `${webawesome}/src/components/card/card.ts`, // built dist component isn't present
    tsconfig: `${webawesome}/tsconfig.json`,
  },
];

for (const item of cases) {
  for (const path of [item.manifest, item.entry, item.tsconfig].filter(Boolean)) {
    if (!existsSync(path)) throw new Error(`Missing ${path}; set CHARM_CORE / WEBAWESOME to local checkouts`);
  }
}
if (!existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}; set CHROME_PATH`);

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
try {
  for (const item of cases) {
    const manifest = JSON.parse(readFileSync(item.manifest, "utf8"));
    const declaration = manifest.modules.flatMap((module) => module.declarations ?? []).find((d) => d.tagName === item.tag);
    assert.ok(declaration, `${item.tag} is absent from ${item.manifest}`);
    // Neither checked-in CEM has x-ssr yet. This only pilots the runtime path.
    const selected = { modules: [{ declarations: [{ tagName: item.tag, "x-ssr": { domComplexity: "full" } }] }] };
    const built = await build({
      entryPoints: [item.entry],
      ...(item.tsconfig ? { tsconfig: item.tsconfig } : {}),
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      target: "es2020",
      logLevel: "silent",
    });
    const bundle = built.outputFiles[0].text;
    const ssr = await createSsr({ wasm, manifest: selected, components: bundle });
    const pageHtml = ssr.render(`<${item.tag}></${item.tag}>`);

    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const client = await page.evaluate(async (source, tag) => {
      (0, eval)(source);
      const el = document.createElement(tag);
      document.body.append(el);
      await el.updateComplete;
      const root = el.shadowRoot;
      return {
        defined: !!customElements.get(tag),
        elements: [...root.querySelectorAll("*")].map((node) => node.localName),
        cssRules: [...root.adoptedStyleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)),
      };
    }, bundle, item.tag);
    await page.close();

    const serverPage = await browser.newPage();
    await serverPage.setContent(`<!doctype html>${pageHtml}`);
    const server = await serverPage.evaluate((tag) => {
      const root = document.querySelector(tag)?.shadowRoot;
      if (!root) return null;
      const styles = [...root.querySelectorAll("style")];
      const cssRules = styles.flatMap((style) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(style.textContent);
        return [...sheet.cssRules].map((rule) => rule.cssText);
      });
      return {
        elements: [...root.querySelectorAll("*:not(style)")].map((node) => node.localName),
        cssRules,
      };
    }, item.tag);
    await serverPage.close();
    assert.ok(server, `${item.tag} did not parse as declarative shadow DOM`);

    const elementStructureMatches = JSON.stringify(client.elements) === JSON.stringify(server.elements);
    const stylesheetRulesMatch = JSON.stringify(client.cssRules) === JSON.stringify(server.cssRules);
    if (!client.defined || !elementStructureMatches || !stylesheetRulesMatch || pageErrors.length) {
      process.exitCode = 1;
    }
    console.log(JSON.stringify({
      library: item.name,
      tag: item.tag,
      bundleBytes: Buffer.byteLength(bundle),
      ssrBytes: pageHtml.length,
      registeredInBrowser: client.defined,
      elementStructureMatches,
      browserCssRules: client.cssRules.length,
      serverCssRules: server.cssRules.length,
      stylesheetRulesMatch,
      pageErrors,
    }));
  }
} finally {
  await browser.close();
}
