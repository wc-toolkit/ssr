import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { createSsr } from "../../packages/ssr/dist/index.js";
import { generateCem } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/core/dist/pipeline.js";
import { reduceManifest } from "@wc-toolkit/cem-ssr-metadata";
import { ssrMetadataPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";
import { litPlugin } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/plugins/lit/dist/index.js";

// Read-only integration probe. Library bundles are built in memory; neither library
// is built, changed, or committed here. Override the paths with environment variables.
const charm = process.env.CHARM_CORE ?? "/Users/burtonsmith/Projects/charm-ux/core";
const webawesome = process.env.WEBAWESOME ?? "/Users/burtonsmith/Projects/webawesome/packages/webawesome";
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const wasm = readFileSync(new URL("../../target/wasm32-wasip1/release/ssr_wasm.wasm", import.meta.url));

const libraries = {
  charm: {
    entries: [
      `${charm}/packages/core/dist/components/card/index.js`,
      `${charm}/packages/core/dist/components/button/index.js`,
      `${charm}/packages/core/dist/components/icon/index.js`,
    ],
    manifest: `${charm}/packages/core/custom-elements.json`,
    tsconfig: `${charm}/packages/core/tsconfig.json`,
  },
  webawesome: {
    entries: [
      `${webawesome}/src/components/card/card.ts`,
      `${webawesome}/src/components/button/button.ts`,
      `${webawesome}/src/components/icon/icon.ts`,
    ],
    manifest: `${webawesome}/custom-elements.json`,
    tsconfig: `${webawesome}/tsconfig.json`,
  },
};

// Metadata comes from the cem-generator pipeline (cross-file framework detection and slot
// detection), not from hand-written values. The analyzer plugin sees one file at a time and
// would classify these inherited Lit components as vanilla.
// Metadata keyed by library, then tag name, for every custom element the generator finds.
const generated = new Map();
for (const [library, paths] of Object.entries(libraries)) {
  // litPlugin supplies the declared slots that the metadata reads (as in Web Awesome's own config).
  const manifest = reduceManifest(generateCem({ tsConfigPath: paths.tsconfig, plugins: [litPlugin(), ssrMetadataPlugin({ output: false })] }));
  const byTag = new Map();
  for (const declaration of manifest.modules.flatMap((module) => module.declarations ?? [])) {
    if (declaration.tagName && declaration["x-ssr"]) byTag.set(declaration.tagName, declaration["x-ssr"]);
  }
  generated.set(library, byTag);
}

// Each case is one element's markup, parsed in the browser exactly as it is on the server.
const cases = [
  { library: "charm", name: "defaults", tag: "ch-card", markup: "<ch-card></ch-card>" },
  {
    library: "charm",
    name: "nested button in the card body",
    tag: "ch-card",
    markup: '<ch-card heading="Title"><ch-button>Go</ch-button></ch-card>',
  },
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
    name: "nested button in the card body",
    tag: "wa-card",
    markup: "<wa-card><wa-button>Go</wa-button></wa-card>",
  },
  {
    library: "charm",
    name: "icon inside a button inside the card",
    tag: "ch-card",
    markup: '<ch-card><ch-button><ch-icon name="check"></ch-icon>Go</ch-button></ch-card>',
  },
  {
    library: "webawesome",
    name: "icon inside a button inside the card",
    tag: "wa-card",
    markup: '<wa-card><wa-button><wa-icon name="check"></wa-icon>Go</wa-button></wa-card>',
  },
  {
    library: "webawesome",
    name: "appearance, header and footer slots",
    tag: "wa-card",
    markup:
      '<wa-card appearance="filled" with-header with-footer><h3 slot="header">Head</h3><p>Body</p><span slot="footer">Foot</span></wa-card>',
  },
];

for (const paths of Object.values(libraries)) {
  for (const path of [...paths.entries, paths.manifest, paths.tsconfig].filter(Boolean)) {
    if (!existsSync(path)) throw new Error(`Missing ${path}; set CHARM_CORE / WEBAWESOME to local checkouts`);
  }
}
if (!existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}; set CHROME_PATH`);

const bundles = new Map();
for (const [library, paths] of Object.entries(libraries)) {
  // One virtual entry that imports every component, so the bundle registers all of them.
  const contents = paths.entries.map((entry) => `import ${JSON.stringify(entry)};`).join("\n");
  const built = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: "js" },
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
      manifest: {
        modules: [
          {
            declarations: [...generated.get(testCase.library)].map(([tagName, metadata]) => ({
              tagName,
              "x-ssr": metadata,
            })),
          },
        ],
      },
      components: bundle,
    });
    const serverHtml = ssr.render(testCase.markup);

    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const client = await page.evaluate(
      async (source, tag, markup) => {
        // Indirect eval runs the bundle in the page's global scope, as a script tag would.
        // oxlint-disable-next-line no-eval
        (0, eval)(source);
        document.body.innerHTML = markup;
        const hosts = [...document.body.querySelectorAll(tag)];
        await Promise.all(hosts.map((el) => el.updateComplete));
        // Every element that has a shadow root, in document order, so nested hosts are compared too.
        const shadowHosts = [...document.body.querySelectorAll("*")].filter((el) => el.shadowRoot);
        const hostsSnapshot = shadowHosts.map((el) => ({
          tag: el.localName,
          elements: [...el.shadowRoot.querySelectorAll("*:not(style)")].map((node) => ({
            tag: node.localName,
            // Class names are a token set: spacing differences are not a rendering difference.
            attrs: [...node.attributes]
              .map((a) =>
                a.name === "class" ? `class=${a.value.trim().split(/\s+/).sort().join(" ")}` : `${a.name}=${a.value}`,
              )
              .sort(),
          })),
          cssRules: [...el.shadowRoot.adoptedStyleSheets].flatMap((sheet) =>
            [...sheet.cssRules].map((rule) => rule.cssText),
          ),
        }));
        return { defined: !!customElements.get(tag), hosts: hostsSnapshot };
      },
      bundle,
      testCase.tag,
      testCase.markup,
    );
    await page.close();

    const serverPage = await browser.newPage();
    await serverPage.setContent(`<!doctype html>${serverHtml}`);
    const server = await serverPage.evaluate(() => {
      const shadowHosts = [...document.body.querySelectorAll("*")].filter((el) => el.shadowRoot);
      return shadowHosts.map((el) => ({
        tag: el.localName,
        elements: [...el.shadowRoot.querySelectorAll("*:not(style)")].map((node) => ({
          tag: node.localName,
          attrs: [...node.attributes]
            .map((a) =>
              a.name === "class" ? `class=${a.value.trim().split(/\s+/).sort().join(" ")}` : `${a.name}=${a.value}`,
            )
            .sort(),
        })),
        cssRules: [...el.shadowRoot.querySelectorAll("style")].flatMap((style) => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(style.textContent);
          return [...sheet.cssRules].map((rule) => rule.cssText);
        }),
      }));
    });
    await serverPage.close();
    assert.ok(server.length > 0, `${testCase.tag} did not parse as declarative shadow DOM`);

    const structureMatches =
      JSON.stringify(client.hosts.map((h) => [h.tag, h.elements])) ===
      JSON.stringify(server.map((h) => [h.tag, h.elements]));
    const stylesheetRulesMatch =
      JSON.stringify(client.hosts.map((h) => h.cssRules)) === JSON.stringify(server.map((h) => h.cssRules));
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
        shadowHosts: client.hosts.map((h) => h.tag),
        browserElements: client.hosts.reduce((total, h) => total + h.elements.length, 0),
        serverElements: server.reduce((total, h) => total + h.elements.length, 0),
        browserCssRules: client.hosts.reduce((total, h) => total + h.cssRules.length, 0),
        serverCssRules: server.reduce((total, h) => total + h.cssRules.length, 0),
        pageErrors,
        ...(structureMatches ? {} : { browser: client.hosts, server }),
      }),
    );
  }
} finally {
  await browser.close();
}
process.exitCode = failures ? 1 : 0;
