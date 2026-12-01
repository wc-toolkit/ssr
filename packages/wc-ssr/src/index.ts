import { createWasiImports } from "./wasi.js";

export { clearServerShadowRootsScript } from "./hydration.js";

export interface SsrOptions {
  /**
   * The `wc_ssr_wasm.wasm` module: a precompiled `WebAssembly.Module` (required on edge
   * runtimes such as Cloudflare Workers, which do not compile from bytes), or its bytes,
   * or a promise for either. Optional in Node, where `@wc-toolkit/wc-ssr` loads the bundled module.
   */
  wasm?: WebAssembly.Module | BufferSource | Promise<WebAssembly.Module | BufferSource>;
  /**
   * Custom Elements Manifest with `x-ssr` metadata, as an object or JSON string. Optional:
   * without one, every element the components define renders as `minimal`. With one, only
   * the elements it lists are rendered.
   */
  manifest?: object | string;
  /** Bundled component JavaScript, which calls `customElements.define`. */
  components: string;
  /** Props keyed by tag name, applied to every instance of that element. */
  state?: Record<string, unknown>;
  /** Limits for each render. Defaults apply when omitted. */
  limits?: RenderLimits;
}

export interface RenderLimits {
  /** Longest one render may run, in milliseconds. `false` disables the limit. Default 5000. */
  timeoutMs?: number | false;
  /** Most memory one render may allocate, in bytes. `false` disables the limit. Default 64 MiB. */
  memoryBytes?: number | false;
}

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MEMORY_BYTES = 64 * 1024 * 1024;

export interface RenderOptions {
  /** Overrides the default state for this render. */
  state?: Record<string, unknown>;
}

export interface Ssr {
  /** Renders every declared custom element in `html` to Declarative Shadow DOM. */
  render(html: string, options?: RenderOptions): string;
}

/**
 * What `createSsr` returns: an `Ssr` with timing support. Code that only needs `render`
 * can keep typing its values as `Ssr`, and hand-written `Ssr` objects stay valid.
 */
export interface ProfiledSsr extends Ssr {
  /**
   * Same output as `render`, plus timings for one render. Use it for diagnosis; it
   * adds a little overhead, so do not use it for production traffic.
   */
  renderProfiled(html: string, options?: RenderOptions): { html: string; profile: RenderProfile };
}

export interface RenderProfile {
  /** Host-side milliseconds: encoding the request, the wasm call, and decoding the reply. */
  host: { encodeMs: number; wasmMs: number; decodeMs: number };
  /**
   * Renderer stages, `{ stage: { ms, count } }`, summed over the render. Stages that
   * contain other stages (`rewrite.lol_html_pass`, `element.render_total`) include them.
   */
  stages: Record<string, { ms: number; count: number }>;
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
  profile?: Record<string, { ms: number; count: number }>;
}

export async function createSsr(options: SsrOptions): Promise<ProfiledSsr> {
  if (options.wasm === undefined) {
    throw new SsrError(
      "`wasm` is required on this runtime. In Node, import createSsr from '@wc-toolkit/wc-ssr' to load it automatically.",
    );
  }
  const exports = await instantiate(await options.wasm);
  const manifestJson =
    options.manifest === undefined
      ? ""
      : typeof options.manifest === "string"
        ? options.manifest
        : JSON.stringify(options.manifest);
  const defaultStateJson = JSON.stringify(options.state ?? {});
  const limits = {
    timeoutMs: limitValue(options.limits?.timeoutMs, DEFAULT_TIMEOUT_MS),
    memoryBytes: limitValue(options.limits?.memoryBytes, DEFAULT_MEMORY_BYTES),
  };

  const request = (rawHtml: string, renderOptions: RenderOptions | undefined) => ({
    rawHtml,
    manifestJson,
    componentBundleJs: options.components,
    stateJson: renderOptions?.state ? JSON.stringify(renderOptions.state) : defaultStateJson,
    limits,
  });

  return {
    render(rawHtml, renderOptions) {
      return call(exports, request(rawHtml, renderOptions), false).html;
    },
    renderProfiled(rawHtml, renderOptions) {
      const response = call(exports, { ...request(rawHtml, renderOptions), profile: true }, true);
      return {
        html: response.html,
        profile: { host: response.host!, stages: response.profile ?? {} },
      };
    },
  };
}

function limitValue(value: number | false | undefined, fallback: number): number | null {
  if (value === false) return null;
  return value ?? fallback;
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

interface CallResult {
  html: string;
  profile?: Record<string, { ms: number; count: number }>;
  host?: RenderProfile["host"];
}

function call(exports: WasmExports, request: object, profiling: boolean): CallResult {
  const encodeStart = now();
  const input = new TextEncoder().encode(JSON.stringify(request));
  const inputPtr = exports.wc_alloc(input.length);
  new Uint8Array(exports.memory.buffer, inputPtr, input.length).set(input);
  const wasmStart = now();

  const packed = exports.wc_render(inputPtr, input.length);
  exports.wc_free(inputPtr, input.length);

  const outputPtr = Number(packed >> 32n);
  const outputLen = Number(packed & 0xffffffffn);
  const wasmEnd = now();
  const raw = new TextDecoder().decode(new Uint8Array(exports.memory.buffer, outputPtr, outputLen));
  exports.wc_free(outputPtr, outputLen);

  const response = JSON.parse(raw) as RenderResponse;
  const decodeEnd = now();
  if (!response.ok) throw new SsrError(response.error ?? "render failed");
  const result: CallResult = { html: response.html ?? "", profile: response.profile };
  if (profiling) {
    result.host = {
      encodeMs: wasmStart - encodeStart,
      wasmMs: wasmEnd - wasmStart,
      decodeMs: decodeEnd - wasmEnd,
    };
  }
  return result;
}

const now = () => performance.now();
