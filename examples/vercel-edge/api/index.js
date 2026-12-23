import { createSsr } from "@wc-toolkit/ssr";
import wasmModule from "../lib/ssr_wasm.wasm?module";
import components from "../lib/components.js";

export const config = { runtime: "edge" };

const manifest = {
  modules: [
    {
      declarations: [
        { tagName: "my-counter", "x-ssr": {} },
        { tagName: "my-card", "x-ssr": {} },
      ],
    },
  ],
};

const ssrPromise = createSsr({ wasm: wasmModule, manifest, components });

export default async function handler() {
  const page =
    '<!doctype html><html><body><h1>Edge</h1><my-counter start="5"></my-counter><my-card></my-card></body></html>';
  const ssr = await ssrPromise;
  const html = ssr.render(page, { state: { "my-card": { items: ["x", "y"] } } });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
