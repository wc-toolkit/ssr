import { mkdir, writeFile } from "node:fs/promises";
import { createTestSsr, readExample, ssrManifest } from "../tests/helpers.mjs";
import { clearServerShadowRootsScript } from "../packages/ssr/dist/index.js";

const cases = [
  {
    name: "vanilla",
    components: readExample("examples/components.js"),
    manifest: ssrManifest([
      { kind: "class", name: "MyCounter", tagName: "my-counter" },
      { kind: "class", name: "MyCard", tagName: "my-card" },
      { kind: "class", name: "MyBadge", tagName: "my-badge", "x-ssr": { staticStyles: ".badge { color: red; }" } },
    ]),
    html: '<my-counter start="3"></my-counter><my-badge></my-badge>',
    state: { "my-card": { items: ["a", "b"] } },
    cardHtml: "<my-card></my-card>",
  },
  {
    name: "lit",
    components: readExample("examples/lit/dist/counter.js"),
    manifest: ssrManifest([{ kind: "class", name: "LitCounter", tagName: "lit-counter", "x-ssr": { domComplexity: "full" } }]),
    html: '<lit-counter start="3"></lit-counter>',
  },
  {
    name: "fast",
    components: readExample("examples/fast/dist/counter.js"),
    manifest: ssrManifest([
      { kind: "class", name: "FastCounter", tagName: "fast-counter", "x-ssr": { domComplexity: "full" } },
    ]),
    html: '<fast-counter start="3"></fast-counter>',
  },
  {
    name: "stencil",
    components: readExample("examples/stencil/dist-bundle/counter.js"),
    manifest: ssrManifest([
      { kind: "class", name: "StencilCounter", tagName: "stencil-counter", "x-ssr": { domComplexity: "full" } },
    ]),
    html: '<stencil-counter start="3"></stencil-counter>',
  },
  {
    name: "lwc",
    components: readExample("examples/lwc/dist/counter.js"),
    manifest: ssrManifest([{ kind: "class", name: "Counter", tagName: "c-counter", "x-ssr": { domComplexity: "full" } }]),
    html: '<c-counter start="3"></c-counter>',
  },
];

const rendered = [];
for (const testCase of cases) {
  const ssr = await createTestSsr({ manifest: testCase.manifest, components: testCase.components });
  const html = ssr.render(testCase.html, testCase.state ? { state: testCase.state } : {});
  const cardHtml = testCase.cardHtml ? ssr.render(testCase.cardHtml, { state: testCase.state }) : "";
  rendered.push({ name: testCase.name, html: html + cardHtml });
}

const body = rendered.map((r) => `<section id="${r.name}">\n${r.html}\n</section>`).join("\n");
await mkdir("tmp", { recursive: true });
await writeFile(
  "tmp/dsd-ssr-only.html",
  `<!doctype html><html><head><meta charset="utf-8"></head><body>\n${body}\n</body></html>\n`,
);
console.log(rendered.map((r) => `${r.name}: ${r.html.length} chars`).join("\n"));

const bundles = [
  readExample("examples/components.js"),
  readExample("examples/lit/dist/counter.js"),
  readExample("examples/fast/dist/counter.js"),
  readExample("examples/stencil/dist-bundle/counter.js"),
  readExample("examples/lwc/dist/counter.js"),
];
for (const bundle of bundles) {
  if (bundle.includes("</script")) throw new Error("bundle contains </script>; escape before inlining");
}
const inlined =
  `<script>globalThis.process = { env: { NODE_ENV: "production" } };</script>\n` +
  bundles.map((bundle) => `<script>\n${bundle}\n</script>`).join("\n");
await writeFile(
  "tmp/dsd-hydrate.html",
  `<!doctype html><html><head><meta charset="utf-8"></head><body>\n${body}\n${inlined}\n</body></html>\n`,
);

await writeFile(
  "tmp/dsd-hydrate-replace.html",
  `<!doctype html><html><head><meta charset="utf-8"></head><body>\n${body}\n${clearServerShadowRootsScript}\n${inlined}\n</body></html>\n`,
);
