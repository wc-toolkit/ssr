import { createWasiImports } from "./wasi.js";

export { clearServerShadowRootsScript } from "./hydration.js";

export interface SsrOptions {
  /** Compiled `wc_ssr_wasm.wasm` bytes, or a promise for them. */
  wasm: BufferSource | Promise<BufferSource>;
  /** Custom Elements Manifest with `x-ssr` metadata, as an object or JSON string. */
  manifest: object | string;
  /** Bundled component JavaScript, which calls `customElements.define`. */
  components: string;
  /** Props keyed by tag name, applied to every instance of that element. */
  state?: Record<string, unknown>;
}

export interface RenderOptions {
  /** Overrides the default state for this render. */
  state?: Record<string, unknown>;
}

export interface Ssr {
  /** Renders every declared custom element in `html` to Declarative Shadow DOM. */
  render(html: string, options?: RenderOptions): string;
}

export class SsrError extends Error {
  override name = "SsrError";
}

interface WasmExports {
  memory: WebAssembly.Memory;
  wc_alloc(len: number): number;
  wc_free(ptr: number, len: number): void;
  wc_render(ptr: number, len: number): bigint;
}

interface RenderResponse {
  ok: boolean;
  html?: string;
  error?: string;
}

export async function createSsr(options: SsrOptions): Promise<Ssr> {
  const exports = await instantiate(await options.wasm);
  const manifestJson = typeof options.manifest === "string" ? options.manifest : JSON.stringify(options.manifest);
  const defaultStateJson = JSON.stringify(options.state ?? {});

  return {
    render(rawHtml, renderOptions) {
      const stateJson = renderOptions?.state ? JSON.stringify(renderOptions.state) : defaultStateJson;
      return call(exports, {
        rawHtml,
        manifestJson,
        componentBundleJs: options.components,
        stateJson,
      });
    },
  };
}

const compiled = new WeakMap<object, Promise<WebAssembly.Module>>();

async function instantiate(bytes: BufferSource): Promise<WasmExports> {
  const key = bytes instanceof ArrayBuffer ? bytes : (bytes as ArrayBufferView).buffer;
  let module = compiled.get(key);
  if (!module) {
    module = WebAssembly.compile(bytes);
    compiled.set(key, module);
  }
  let memory: WebAssembly.Memory | undefined;
  const imports = { wasi_snapshot_preview1: createWasiImports(() => memory!) };
  const instance = await WebAssembly.instantiate(await module, imports);
  const exports = instance.exports as unknown as WasmExports;
  memory = exports.memory;
  return exports;
}

function call(exports: WasmExports, request: Record<string, string>): string {
  const input = new TextEncoder().encode(JSON.stringify(request));
  const inputPtr = exports.wc_alloc(input.length);
  new Uint8Array(exports.memory.buffer, inputPtr, input.length).set(input);

  const packed = exports.wc_render(inputPtr, input.length);
  exports.wc_free(inputPtr, input.length);

  const outputPtr = Number(packed >> 32n);
  const outputLen = Number(packed & 0xffffffffn);
  const raw = new TextDecoder().decode(new Uint8Array(exports.memory.buffer, outputPtr, outputLen));
  exports.wc_free(outputPtr, outputLen);

  const response = JSON.parse(raw) as RenderResponse;
  if (!response.ok) throw new SsrError(response.error ?? "render failed");
  return response.html ?? "";
}
