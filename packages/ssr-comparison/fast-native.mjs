import "@microsoft/fast-ssr/install-dom-shim.js";
import fastSSR from "@microsoft/fast-ssr";
import { html } from "@microsoft/fast-element";
import "./fixtures/fast-counter.js";
import { measure } from "./measure.mjs";

const { templateRenderer } = fastSSR();
const collect = (template) => {
  let out = "";
  for (const chunk of templateRenderer.render(template)) out += chunk;
  return out;
};
const one = () => collect(html`<fast-counter start="3"></fast-counter>`);
// FAST's html tag does not render an array of templates, so build the 50 elements as
// interpolations of one template.
const strings = Object.assign(["<main>", ...Array(49).fill(""), "</main>"], {
  raw: ["<main>", ...Array(49).fill(""), "</main>"],
});
const values = Array.from({ length: 50 }, () => html`<fast-counter start="3"></fast-counter>`);
const page = () => collect(html(strings, ...values));

if (one().length !== 116 || page().length < 5000) {
  throw new Error(`unexpected FAST output sizes: ${one().length}, ${page().length}`);
}

const results = [
  { framework: "FAST (@microsoft/fast-ssr)", ...(await measure("1 element", 300, async () => one())) },
  { framework: "FAST (@microsoft/fast-ssr)", ...(await measure("50 elements", 40, async () => page())) },
];
console.log(JSON.stringify(results));
