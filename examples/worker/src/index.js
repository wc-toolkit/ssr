import { createSsr } from "@wc-toolkit/wc-ssr";
import wasmModule from "./wc_ssr_wasm.wasm";
import components from "./components.txt";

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

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/") {
      return new Response("not found", { status: 404 });
    }
    const page =
      '<!doctype html><html><body><h1>Edge</h1><my-counter start="5"></my-counter><my-card></my-card></body></html>';
    const ssr = await ssrPromise;
    const html = ssr.render(page, { state: { "my-card": { items: ["x", "y"] } } });
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  },
};
