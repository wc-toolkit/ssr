import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSsr } from "@wc-toolkit/wc-ssr";
import { nitroRenderHook } from "@wc-toolkit/wc-ssr/middleware";
import manifest from "@wc-toolkit/wc-ssr-example-ui/custom-elements.json";

const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), "node_modules/@wc-toolkit/wc-ssr/dist/wc_ssr_wasm.wasm"));
  const components = await readFile(join(process.cwd(), "public/components.js"), "utf8");
  return createSsr({ wasm, components, manifest });
})();

export default defineNitroPlugin(async (nitroApp) => {
  nitroApp.hooks.hook("render:response", nitroRenderHook(await ssrPromise));
});
