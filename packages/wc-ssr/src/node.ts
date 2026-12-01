import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  compileComponents as compileComponentsWithWasm,
  createSsr as createSsrWithWasm,
  type ProfiledSsr,
  type SsrOptions,
} from "./index.js";

export * from "./index.js";

const wasmPath = fileURLToPath(new URL("./wc_ssr_wasm.wasm", import.meta.url));
let bundledWasm: Promise<Buffer> | undefined;

/** Same as the main entry, but loads the bundled wasm module when `wasm` is omitted. */
export function createSsr(options: SsrOptions): Promise<ProfiledSsr> {
  const wasm = options.wasm ?? (bundledWasm ??= readFile(wasmPath));
  return createSsrWithWasm({ ...options, wasm });
}

/** Same as the main entry, but loads the bundled wasm module when `wasm` is omitted. */
export function compileComponents(options: { wasm?: SsrOptions["wasm"]; components: string }): Promise<Uint8Array> {
  const wasm = options.wasm ?? (bundledWasm ??= readFile(wasmPath));
  return compileComponentsWithWasm({ ...options, wasm });
}
