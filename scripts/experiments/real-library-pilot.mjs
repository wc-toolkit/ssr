import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { createSsr } from "../../packages/wc-ssr-host/dist/index.js";
import { generateCem } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/core/dist/pipeline.js";
import { ssrMetadataPlugin } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/ssr-metadata/dist/index.js";
import { litPlugin } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/plugins/lit/dist/index.js";

// Read-only integration probe. Library bundles are built in memory; neither library
// is built, changed, or committed here. Override the paths with environment variables.
const charm = process.env.CHARM_CORE ?? "/Users/burtonsmith/Projects/charm-ux/core";
const webawesome = process.env.WEBAWESOME ?? "/Users/burtonsmith/Projects/webawesome/packages/webawesome";
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const wasm = readFileSync(new URL("../../target/wasm32-wasip1/release/wc_ssr_wasm.wasm", import.meta.url));

const libraries = {
  charm: {
    entry: `${charm}/packages/core/dist/components/card/index.js`,
    manifest: `${charm}/packages/core/custom-elements.json`,
    tsconfig: `${charm}/packages/core/tsconfig.json`,
    className: "CoreCard",
  },
  webawesome: {
    entry: `${webawesome}/src/components/card/card.ts`,
    manifest: `${webawesome}/custom-elements.json`,
    tsconfig: `${webawesome}/tsconfig.json`,
    className: "WaCard",
  },
};

// Metadata comes from the cem-generator pipeline (cross-file framework detection and slot
// detection), not from hand-written values. The analyzer plugin sees one file at a time and
// would classify these inherited Lit components as vanilla.
const generated = new Map();
for (const [library, paths] of Object.entries(libraries)) {
  // litPlugin supplies the declared slots that the metadata reads (as in Web Awesome's own config).
  const manifest = generateCem({ tsConfigPath: paths.tsconfig, plugins: [litPlugin(), ssrMetadataPlugin()] });
  const declaration = manifest.modules.flatMap((module) => module.declarations ?? []).find((d) => d.name === paths.className);
  assert.ok(declaration?.["x-ssr"], `generator produced no x-ssr for ${paths.className}`);
  generated.set(library, declaration["x-ssr"]);
}

// Each case is one element's markup, parsed in the browser exactly as it is on the server.
const cases = [
  { library: "charm", name: "defaults", tag: "ch-card", markup: "<ch-card></ch-card>" },
  {
    library: "charm",
    name: "heading and subheading attributes",
    tag: "ch-card",
    markup: '<ch-card heading="Title" subheading="Sub" media-position="end"><p>Body</p></ch-card>',
  },
  {
    library: "webawesome",
    name: "defaults",
    tag: "wa-card",
    markup: "<wa-card></wa-card>",
  },
  {
    library: "webawesome",
    name: "appearance, header and footer slots",
    tag: "wa-card",
    markup:
      '<wa-card appearance="filled" with-header with-footer><h3 slot="header">Head</h3><p>Body</p><span slot="footer">Foot</span></wa-card>',
  },
];

for (const [library, paths] of Object.entries(libraries)) {
  for (const path of [paths.entry, paths.manifest, paths.tsconfig].filter(Boolean)) {
    if (!existsSync(path)) throw new Error(`Missing ${path}; set CHARM_CORE / WEBAWESOME to local checkouts`);
  }
}
if (!existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}; set CHROME_PATH`);

const bundles = new Map();
for (const [library, paths] of Object.entries(libraries)) {
  const built = await build({
    entryPoints: [paths.entry],
    ...(paths.tsconfig ? { tsconfig: paths.tsconfig } : {}),
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2020",
    logLevel: "silent",
  });
  bundles.set(library, built.outputFiles[0].text);
}

// Snapshot of a shadow root: element tags with their attributes, and rules in order.
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
let failures = 0;
try {
  for (const testCase of cases) {
    const bundle = bundles.get(testCase.library);
    const ssr = await createSsr({
      wasm,
      manifest: { modules: [{ declarations: [{ tagName: testCase.tag, "x-ssr": generated.get(testCase.library) }] }] },
      components: bundle,
    });
    const serverHtml = ssr.render(testCase.markup);

    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const client = await page.evaluate(
      async (source, tag, markup) => {
        (0, eval)(source);
        document.body.innerHTML = markup;
        const el = document.querySelector(tag);
        await el.updateComplete;
        const root = el.shadowRoot;
        const elements = [...root.querySelectorAll("*:not(style)")].map((node) => ({
          tag: node.localName,
          // Class names are a token set: spacing differences are not a rendering difference.
          attrs: [...node.attributes].map((a) => (a.name === "class" ? `class=${a.value.trim().split(/\s+/).sort().join(" ")}` : `${a.name}=${a.value}`)).sort(),
        }));
        const cssRules = [...root.adoptedStyleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
        return { defined: !!customElements.get(tag), elements, cssRules };
      },
      bundle,
      testCase.tag,
      testCase.markup,
    );
    await page.close();

    const serverPage = await browser.newPage();
    await serverPage.setContent(`<!doctype html>${serverHtml}`);
    const server = await serverPage.evaluate((tag) => {
      const root = document.querySelector(tag)?.shadowRoot;
      if (!root) return null;
      const elements = [...root.querySelectorAll("*:not(style)")].map((node) => ({
        tag: node.localName,
        attrs: [...node.attributes].map((a) => (a.name === "class" ? `class=${a.value.trim().split(/\s+/).sort().join(" ")}` : `${a.name}=${a.value}`)).sort(),
      }));
      const cssRules = [...root.querySelectorAll("style")].flatMap((style) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(style.textContent);
        return [...sheet.cssRules].map((rule) => rule.cssText);
      });
      return { elements, cssRules };
    }, testCase.tag);
    await serverPage.close();
    assert.ok(server, `${testCase.tag} did not parse as declarative shadow DOM`);

    const structureMatches = JSON.stringify(client.elements) === JSON.stringify(server.elements);
    const stylesheetRulesMatch = JSON.stringify(client.cssRules) === JSON.stringify(server.cssRules);
    const ok = client.defined && structureMatches && stylesheetRulesMatch && pageErrors.length === 0;
    if (!ok) failures += 1;
    console.log(
      JSON.stringify({
        library: testCase.library,
        case: testCase.name,
        tag: testCase.tag,
        result: ok ? "match" : "mismatch",
        structureMatches,
        stylesheetRulesMatch,
        browserElements: client.elements.length,
        serverElements: server.elements.length,
        ssrMetadata: generated.get(testCase.library),
        browserCssRules: client.cssRules.length,
        serverCssRules: server.cssRules.length,
        pageErrors,
        ...(structureMatches ? {} : { browser: client.elements, server: server.elements }),
      }),
    );
  }
} finally {
  await browser.close();
}
process.exitCode = failures ? 1 : 0;
