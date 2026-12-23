import { before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const exampleDir = fileURLToPath(new URL("../examples/vercel-edge/", import.meta.url));
const outDir = fileURLToPath(new URL("../tmp/vercel-edge/", import.meta.url));
const bundlePath = `${outDir}handler.mjs`;
let bundleText;

before(async () => {
  if (!existsSync(`${exampleDir}lib/components.js`) || !existsSync(`${exampleDir}lib/ssr_wasm.wasm`)) {
    throw new Error("examples/vercel-edge is not built; run `pnpm build` first");
  }
  const result = await build({
    entryPoints: [`${exampleDir}api/index.js`],
    bundle: true,
    format: "esm",
    platform: "neutral",
    conditions: ["edge-light", "worker", "browser"],
    write: false,
    plugins: [
      {
        name: "wasm-module",
        setup(b) {
          b.onResolve({ filter: /\.wasm\?module$/ }, (args) => ({
            path: resolve(args.resolveDir, args.path.replace(/\?module$/, "")),
            namespace: "wasm-module",
          }));
          b.onLoad({ filter: /.*/, namespace: "wasm-module" }, () => ({
            contents: "export default globalThis.__wasmModule;",
            loader: "js",
          }));
        },
      },
    ],
  });
  bundleText = result.outputFiles[0].text;
  await mkdir(outDir, { recursive: true });
  await writeFile(bundlePath, bundleText);
});

test("the Vercel Edge bundle imports no Node built-ins", () => {
  assert.doesNotMatch(bundleText, /["']node:/);
});

test("the Vercel Edge handler renders the page with Declarative Shadow DOM", async () => {
  globalThis.__wasmModule = await WebAssembly.compile(await readFile(`${exampleDir}lib/ssr_wasm.wasm`));
  const { default: handler, config } = await import(pathToFileURL(bundlePath).href);
  assert.deepEqual(config, { runtime: "edge" });

  const response = await handler(new Request("https://example.test/api"));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  assert.equal(
    await response.text(),
    '<!doctype html><html><body><h1>Edge</h1><my-counter start="5"><template shadowrootmode="open"><p>count: 5</p></template></my-counter><my-card><template shadowrootmode="open"><style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>x</li><li>y</li></ul></template></my-card></body></html>',
  );
});
