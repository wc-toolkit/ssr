import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/wc-ssr";
import { astroMiddleware } from "@wc-toolkit/wc-ssr/middleware";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/wc-ssr/wasm"));
import components from "./components/counter.js?raw";

const ssr = await createSsr({
  wasm,
  components,
  manifest: {
    modules: [{ declarations: [{ tagName: "astro-counter", "x-ssr": {} }] }],
  },
});

export const onRequest = astroMiddleware(ssr);
