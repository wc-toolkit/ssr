import { createWasiImports } from "./wasi.js";

export { clearServerShadowRootsScript } from "./hydration.js";

export interface SsrOptions {
  /**
   * The `wc_ssr_wasm.wasm` module: a precompiled `WebAssembly.Module` (required on edge
   * runtimes such as Cloudflare Workers, which do not compile from bytes), or its bytes,
   * or a promise for either.
   */
  wasm: WebAssembly.Module | BufferSource | Promise<WebAssembly.Module | BufferSource>;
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

async function instantiate(source: WebAssembly.Module | BufferSource): Promise<WasmExports> {
  let module: Promise<WebAssembly.Module>;
  if (source instanceof WebAssembly.Module) {
    module = Promise.resolve(source);
  } else {
    const key = source instanceof ArrayBuffer ? source : (source as ArrayBufferView).buffer;
    const cached = compiled.get(key);
    if (cached) {
      module = cached;
    } else {
      module = WebAssembly.compile(source);
      compiled.set(key, module);
    }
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
