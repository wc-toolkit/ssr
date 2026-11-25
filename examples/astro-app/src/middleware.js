import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/wc-ssr-host";
import { astroMiddleware } from "@wc-toolkit/wc-ssr-host/middleware";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/wc-ssr-host/wasm"));
import components from "./components/counter.js?raw";

const ssr = await createSsr({
  wasm,
  components,
  manifest: {
    modules: [{ declarations: [{ tagName: "astro-counter", "x-ssr": {} }] }],
  },
});

export const onRequest = astroMiddleware(ssr);
