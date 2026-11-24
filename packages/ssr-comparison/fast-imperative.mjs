import "@microsoft/fast-ssr/install-dom-shim.js";
import fastSSR from "@microsoft/fast-ssr";
import { html } from "@microsoft/fast-element";
import "./fixtures/imperative.js";

const { templateRenderer } = fastSSR();
try {
  let out = "";
  for (const chunk of templateRenderer.render(html`<fast-imperative></fast-imperative>`)) out += chunk;
  console.log(out);
} catch (error) {
  console.log(`error: ${error.message}`);
}
