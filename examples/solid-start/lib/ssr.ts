import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSsr } from "@wc-toolkit/ssr";
import manifest from "@wc-toolkit/ssr-example-ui/custom-elements.json";

export const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "public/components.js"), "utf8");
  return createSsr({ wasm, components, manifest });
})();
