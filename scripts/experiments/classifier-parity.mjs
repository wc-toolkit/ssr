import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { createSsr } from "../../packages/ssr/dist/index.js";
import { generateCem } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/core/dist/pipeline.js";
import { reduceManifest } from "@wc-toolkit/cem-ssr-metadata";
import { ssrMetadataPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";
import { litPlugin } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/plugins/lit/dist/index.js";

// Parity sweep over the Web Awesome components: does the server's default render match the
// browser's? Read-only: the library is bundled in memory; each component is rendered once with
// its default markup (`<wa-x></wa-x>`), not with the attributes a real page would set.
const webawesome = process.env.WEBAWESOME ?? "/Users/burtonsmith/Projects/webawesome/packages/webawesome";
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tsconfig = `${webawesome}/tsconfig.json`;
const componentsDir = `${webawesome}/src/components`;
assert.ok(existsSync(tsconfig) && existsSync(chrome), "webawesome checkout or Chrome not found");
const componentModules = readdirSync(componentsDir, { withFileTypes: true })
  .filter((dir) => dir.isDirectory() && existsSync(`${componentsDir}/${dir.name}/${dir.name}.ts`))
  .map((dir) => `${componentsDir}/${dir.name}/${dir.name}.ts`);

const wasm = readFileSync(new URL("../../target/wasm32-wasip1/release/ssr_wasm.wasm", import.meta.url));
const manifest = reduceManifest(generateCem({ tsConfigPath: tsconfig, plugins: [litPlugin(), ssrMetadataPlugin({ output: false })] }));
const declarations = manifest.modules
  .flatMap((module) => module.declarations ?? [])
  .filter((d) => d.tagName && d["x-ssr"] && !d.tagName.startsWith("test-"));

// Same server build as the classifier pilot: Lit's isServer flag is true.
const isServerFlag = {
  name: "server-flag",
  setup(b) {
    b.onResolve({ filter: /lit-html\/is-server\.js$/ }, () => ({ path: "server-flag", namespace: "server-flag" }));
    b.onLoad({ filter: /.*/, namespace: "server-flag" }, () => ({
      contents: "export const isServer = true;",
      loader: "js",
    }));
  },
};
const serverBundle = (
  await build({
    stdin: {
      contents: componentModules.map((m) => `import ${JSON.stringify(m)};`).join("\n"),
      resolveDir: process.cwd(),
      loader: "js",
    },
    plugins: [isServerFlag],
    tsconfig,
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2020",
    logLevel: "silent",
  })
).outputFiles[0].text;
const browserBundle = (
  await build({
    stdin: {
      contents: componentModules.map((m) => `import ${JSON.stringify(m)};`).join("\n"),
      resolveDir: process.cwd(),
      loader: "js",
    },
    tsconfig,
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2020",
    logLevel: "silent",
  })
).outputFiles[0].text;

const ssr = await createSsr({
  wasm,
  manifest: { modules: [{ declarations: declarations.map((d) => ({ tagName: d.tagName, "x-ssr": d["x-ssr"] })) }] },
  components: serverBundle,
});

// Snapshot the shadow root of the first host with a tag, in a page where the root is the
// browser-built one or a parsed declarative shadow root.
const snapshot = (tag) => {
  const host = document.querySelector(tag);
  if (!host?.shadowRoot) return null;
  const normalize = (el) => ({
    tag: el.localName,
    attrs: [...el.attributes]
      .map((a) =>
        a.name === "class" ? `class=${a.value.trim().split(/\s+/).sort().join(" ")}` : `${a.name}=${a.value}`,
      )
      .sort(),
  });
  return {
    elements: [...host.shadowRoot.querySelectorAll("*:not(style)")].map(normalize),
    cssRules: [...host.shadowRoot.querySelectorAll("style")].flatMap((style) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(style.textContent);
      return [...sheet.cssRules].map((rule) => rule.cssText);
    }),
  };
};

// The first element where the browser and the server disagree, for triage.
function firstDifference(browserElements, serverElements) {
  for (let i = 0; i < Math.max(browserElements.length, serverElements.length); i++) {
    const b = browserElements[i];
    const sv = serverElements[i];
    if (JSON.stringify(b) !== JSON.stringify(sv)) return { index: i, browser: b, server: sv };
  }
  return null;
}

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const results = [];
try {
  for (const declaration of declarations) {
    const tag = declaration.tagName;
    const html = (() => {
      try {
        return { value: ssr.render(`<${tag}></${tag}>`) };
      } catch (error) {
        return { error: String(error.message).slice(0, 120) };
      }
    })();
    if (html.error) {
      results.push({ tag, result: "server error", detail: html.error });
      continue;
    }

    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const client = await page.evaluate(
      async (source, tag) => {
        // Indirect eval runs the bundle in the page's global scope, as a script tag would.
        // oxlint-disable-next-line no-eval
        (0, eval)(source);
        document.body.innerHTML = `<${tag}></${tag}>`;
        const el = document.querySelector(tag);
        if (el?.updateComplete) await el.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 0));
        const host = document.querySelector(tag);
        if (!host?.shadowRoot) return null;
        const normalize = (node) => ({
          tag: node.localName,
          attrs: [...node.attributes]
            .map((a) =>
              a.name === "class" ? `class=${a.value.trim().split(/\s+/).sort().join(" ")}` : `${a.name}=${a.value}`,
            )
            .sort(),
        });
        return {
          elements: [...host.shadowRoot.querySelectorAll("*:not(style)")].map(normalize),
          cssRules: [...host.shadowRoot.adoptedStyleSheets].flatMap((sheet) =>
            [...sheet.cssRules].map((rule) => rule.cssText),
          ),
        };
      },
      browserBundle,
      tag,
    );
    await page.close();

    const serverPage = await browser.newPage();
    await serverPage.setContent(`<!doctype html><body>${html.value}</body>`);
    const server = await serverPage.evaluate(snapshot, tag);
    await serverPage.close();

    if (!client || !server) {
      results.push({ tag, result: client ? "no server shadow" : "no browser shadow", pageErrors });
      continue;
    }
    const structure = JSON.stringify(client.elements) === JSON.stringify(server.elements);
    const css = JSON.stringify(client.cssRules) === JSON.stringify(server.cssRules);
    results.push({
      tag,
      classification: declaration["x-ssr"].domComplexity,
      result: structure && css ? "match" : structure ? "css differs" : "structure differs",
      browserElements: client.elements.length,
      serverElements: server.elements.length,
      browserCssRules: client.cssRules.length,
      serverCssRules: server.cssRules.length,
      pageErrors,
      ...(structure ? {} : { firstDifference: firstDifference(client.elements, server.elements) }),
    });
  }
} finally {
  await browser.close();
}

const summary = results.reduce((acc, r) => ((acc[r.result] = (acc[r.result] ?? 0) + 1), acc), {});
console.log(JSON.stringify({ total: results.length, summary }, null, 2));
for (const r of results.filter((r) => r.result !== "match")) console.log(JSON.stringify(r));
