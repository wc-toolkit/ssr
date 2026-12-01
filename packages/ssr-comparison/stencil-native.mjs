import { renderToString } from "../../examples/stencil/hydrate/index.mjs";
import { measure } from "./measure.mjs";

const options = { fullDocument: false, serializeShadowRoot: "declarative-shadow-dom" };
const ONE = '<stencil-counter start="3"></stencil-counter>';
const one = async () => (await renderToString(ONE, options)).html;
const page = async () => (await renderToString(`<main>${ONE.repeat(50)}</main>`, options)).html;

if (!(await one()).includes("count: 3") || !(await page()).includes("<template shadowrootmode=")) {
  throw new Error("unexpected Stencil hydrate output");
}

const results = [
  { framework: "Stencil (hydrate app)", ...(await measure("1 element", 300, one)) },
  { framework: "Stencil (hydrate app)", ...(await measure("50 elements", 40, page)) },
];
console.log(JSON.stringify(results));
