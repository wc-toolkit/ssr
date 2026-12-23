import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { build } from "esbuild";
import { createSsr } from "../../packages/ssr/dist/index.js";
import { generateCem } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/core/dist/pipeline.js";
import { reduceManifest } from "@wc-toolkit/cem-ssr-metadata";
import { ssrMetadataPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";
import { litPlugin } from "/Users/burtonsmith/Projects/wc-toolkit/cem-generator/packages/plugins/lit/dist/index.js";

// Classifier check: does `domComplexity: "client-only"` agree with whether the component
// can render on the server at all? Read-only; the library is bundled in memory.
const webawesome = process.env.WEBAWESOME ?? "/Users/burtonsmith/Projects/webawesome/packages/webawesome";
const tsconfig = `${webawesome}/tsconfig.json`;
// The package entry only exports components; registration happens when each component module
// is imported. Import every component module directly so all of them are defined.
const componentsDir = `${webawesome}/src/components`;
const componentModules = readdirSync(componentsDir, { withFileTypes: true })
  .filter((dir) => dir.isDirectory() && existsSync(`${componentsDir}/${dir.name}/${dir.name}.ts`))
  .map((dir) => `${componentsDir}/${dir.name}/${dir.name}.ts`);
assert.ok(existsSync(tsconfig) && componentModules.length > 20, "webawesome checkout not found");

const wasm = readFileSync(new URL("../../target/wasm32-wasip1/release/ssr_wasm.wasm", import.meta.url));
const manifest = reduceManifest(generateCem({ tsConfigPath: tsconfig, plugins: [litPlugin(), ssrMetadataPlugin({ output: false })] }));
const declarations = manifest.modules
  .flatMap((module) => module.declarations ?? [])
  .filter((d) => d.tagName && d["x-ssr"]);
assert.ok(declarations.length > 20, `expected many elements, got ${declarations.length}`);

// Server build: Lit's isServer flag is true, as in Lit's own SSR build. Components that guard
// browser-only code with `if (isServer) return;` then take their server path. This changes only
// the flag; it does not switch Lit to its SSR implementation.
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
const built = await build({
  plugins: [isServerFlag],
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
});
const components = built.outputFiles[0].text;

const ssrManifest = {
  modules: [{ declarations: declarations.map((d) => ({ tagName: d.tagName, "x-ssr": d["x-ssr"] })) }],
};
const ssr = await createSsr({ wasm, manifest: ssrManifest, components });

// Test-only fixtures inside the library source are not published components.
const publishedDeclarations = declarations.filter((d) => !d.tagName.startsWith("test-"));

const rows = [];
for (const declaration of publishedDeclarations) {
  const tag = declaration.tagName;
  const complexity = declaration["x-ssr"].domComplexity;
  let outcome;
  try {
    const html = ssr.render(`<${tag}></${tag}>`);
    outcome = html.includes("shadowrootmode") ? "renders" : "renders without shadow";
  } catch (error) {
    outcome = `error: ${String(error.message).slice(0, 90)}`;
  }
  rows.push({ tag, complexity, outcome });
}

// Second check: would a client-only component render on the server if the classifier allowed it?
// If it does, the classification is a false positive that drops server output unnecessarily.
const forcedManifest = {
  modules: [
    {
      declarations: publishedDeclarations.map((d) => ({
        tagName: d.tagName,
        "x-ssr": { ...d["x-ssr"], domComplexity: "full" },
      })),
    },
  ],
};
const forced = await createSsr({ wasm, manifest: forcedManifest, components });
for (const row of rows.filter((r) => r.complexity === "client-only")) {
  try {
    const html = forced.render(`<${row.tag}></${row.tag}>`);
    row.forcedFull = html.includes("shadowrootmode") ? "renders" : "renders without shadow";
  } catch (error) {
    row.forcedFull = `error: ${String(error.message).slice(0, 90)}`;
  }
}

const clientOnly = rows.filter((r) => r.complexity === "client-only");
const others = rows.filter((r) => r.complexity !== "client-only");
const falseClientOnly = clientOnly.filter((r) => r.outcome === "renders");
const missedClientOnly = others.filter((r) => r.outcome.startsWith("error"));
console.log(
  JSON.stringify(
    {
      total: rows.length,
      clientOnly: clientOnly.length,
      falseClientOnly: falseClientOnly.map((r) => r.tag),
      missedClientOnly: missedClientOnly.map((r) => ({ tag: r.tag, outcome: r.outcome })),
    },
    null,
    2,
  ),
);
for (const row of rows)
  console.log(
    `${row.tag.padEnd(24)} ${row.complexity.padEnd(12)} ${row.outcome}${row.forcedFull ? "  | forced full: " + row.forcedFull : ""}`,
  );
