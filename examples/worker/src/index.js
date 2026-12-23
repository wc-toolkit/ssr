import { createEdgePreset } from "@wc-toolkit/ssr-example-ui/ssr-edge";
import wasmModule from "./ssr_wasm.wasm";
import components from "./components.txt";

const { renderPage } = createEdgePreset({ components, wasm: wasmModule });

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/") {
      return new Response("not found", { status: 404 });
    }
    const page =
      '<!doctype html><html><body><h1>Edge</h1><acme-counter start="5"></acme-counter><acme-card></acme-card></body></html>';
    const html = await renderPage(page, { state: { "acme-card": { items: ["x", "y"] } } });
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  },
};
