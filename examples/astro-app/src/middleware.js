import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createSsr } from "@wc-toolkit/ssr";
import { renderResponse } from "@wc-toolkit/ssr/middleware";

const require = createRequire(import.meta.url);
const wasm = await readFile(require.resolve("@wc-toolkit/ssr/wasm"));
import components from "./components/counter.js?raw";

const ssr = await createSsr({
  wasm,
  components,
  manifest: {
    "astro-counter": {},
  },
});

export const onRequest = async (context, next) => renderResponse(ssr, await next());
