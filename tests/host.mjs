import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { WASI } from "node:wasi";

const wasmPath = fileURLToPath(new URL("../target/wasm32-wasip1/release/wc_ssr_wasm.wasm", import.meta.url));

export async function createRenderer() {
  const wasi = new WASI({ version: "preview1" });
  const { instance } = await WebAssembly.instantiate(await readFile(wasmPath), wasi.getImportObject());
  wasi.initialize(instance);
  const { memory, wc_alloc, wc_free, wc_render } = instance.exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  return async function renderHtml({ rawHtml, manifestJson, componentBundleJs, stateJson }) {
    const input = encoder.encode(
      JSON.stringify({ rawHtml, manifestJson, componentBundleJs, stateJson }),
    );
    const inputPtr = wc_alloc(input.length);
    new Uint8Array(memory.buffer, inputPtr, input.length).set(input);

    const packed = wc_render(inputPtr, input.length);
    wc_free(inputPtr, input.length);

    const outputPtr = Number(packed >> 32n);
    const outputLen = Number(packed & 0xffffffffn);
    const response = JSON.parse(decoder.decode(new Uint8Array(memory.buffer, outputPtr, outputLen)));
    wc_free(outputPtr, outputLen);

    if (!response.ok) throw new Error(response.error);
    return response.html;
  };
}
