import { readFile } from "node:fs/promises";
import { createSsr } from "../packages/wc-ssr-host/dist/index.js";

const runtime =
  typeof Bun !== "undefined"
    ? `bun ${Bun.version}`
    : typeof Deno !== "undefined"
      ? `deno ${Deno.version.deno}`
      : `node ${process.versions.node}`;
const [wasm, components] = await Promise.all([
  readFile(new URL("../packages/wc-ssr-host/dist/wc_ssr_wasm.wasm", import.meta.url)),
  readFile(new URL("../examples/components.js", import.meta.url), "utf8"),
]);
const manifest = {
  modules: [{ declarations: [{ tagName: "my-counter", "x-ssr": {} }] }],
};
const ssr = await createSsr({ wasm, manifest, components });
const html = ssr.render('<my-counter start="3"></my-counter>');
const expected = '<my-counter start="3"><template shadowrootmode="open"><p>count: 3</p></template></my-counter>';
if (html !== expected) {
  console.error(`[${runtime}] unexpected output: ${html}`);
  process.exit(1);
}
console.log(`[${runtime}] ok`);
