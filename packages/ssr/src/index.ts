import { createWasiImports } from "./wasi.js";
import { createPresetWith } from "./preset.js";

export { clearServerShadowRootsScript, hydrationScript, type HydrationMode } from "./hydration.js";
export type { Preset, PresetOptions, PresetRenderOptions } from "./preset.js";

export interface SsrOptions {
  /**
   * The `ssr_wasm.wasm` module: a precompiled `WebAssembly.Module` (required on edge
   * runtimes such as Cloudflare Workers, which do not compile from bytes), or its bytes,
   * or a promise for either. Optional in Node, where `@wc-toolkit/ssr` loads the bundled module.
   */
  wasm?: WebAssembly.Module | BufferSource | Promise<WebAssembly.Module | BufferSource>;
  /**
   * Custom Elements Manifest with `x-ssr` metadata, as an object or JSON string. Optional:
   * without one, every element the components define renders as `minimal`. With one, only
   * the elements it lists are rendered.
   */
  manifest?: object | string;
  /**
   * Bundled component JavaScript, which calls `customElements.define`. Required unless
   * `artifact` is given. Pass one or the other, not both.
   */
  components?: string;
  /**
   * A bundle from `compileComponents`. The renderer loads its bytecode and skips compiling the
   * source. Use it when the components are built once, ahead of time. The artifact must come
   * from the same `@wc-toolkit/ssr` build as the wasm it is loaded into.
   */
  artifact?: Uint8Array;
  /** Props keyed by tag name, applied to every instance of that element. */
  state?: Record<string, unknown>;
  /** Limits for each render. Defaults apply when omitted. */
  limits?: RenderLimits;
  /**
   * Called once per tag when a render finds a custom element that the manifest doesn't list, so
   * it is left for the client. Defaults to `console.warn`. Pass `false` to turn the warning off.
   * Has no effect without a manifest, since every element then renders.
   */
  onWarning?: ((message: string) => void) | false;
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
  wc_compile_artifact(ptr: number, len: number): bigint;
  wc_load_artifact(ptr: number, len: number): bigint;
  wc_load_manifest(ptr: number, len: number): bigint;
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
      "`wasm` is required on this runtime. In Node, import createSsr from '@wc-toolkit/ssr' to load it automatically.",
    );
  }
  if (options.components !== undefined && options.artifact !== undefined) {
    throw new SsrError("Pass `components` or `artifact`, not both.");
  }
  if (options.components === undefined && options.artifact === undefined) {
    throw new SsrError("`components` (the bundled component source) or `artifact` is required.");
  }
  const exports = await instantiate(await options.wasm);
  if (options.artifact !== undefined) {
    const loaded = callEnvelope(exports, "wc_load_artifact", options.artifact);
    if (!loaded.ok) throw new SsrError(loaded.message);
  }
  const manifestJson =
    options.manifest === undefined
      ? ""
      : typeof options.manifest === "string"
        ? options.manifest
        : JSON.stringify(options.manifest);
  const loadedManifest = callEnvelope(exports, "wc_load_manifest", manifestJson);
  if (!loadedManifest.ok) throw new SsrError(loadedManifest.message);
  const defaultStateJson = JSON.stringify(options.state ?? {});
  const manifestTags = manifestTagNames(manifestJson);
  const warned = new Set<string>();
  const warnUnmanifested = (rawHtml: string) => {
    if (!manifestTags || options.onWarning === false) return;
    const warn = options.onWarning ?? console.warn;
    for (const match of rawHtml.matchAll(CUSTOM_ELEMENT_TAG)) {
      const tag = match[1];
      if (manifestTags.has(tag) || warned.has(tag)) continue;
      warned.add(tag);
      warn(`@wc-toolkit/ssr: <${tag}> is not in the manifest, so it is left for the client. Add it to the manifest to render it on the server.`);
    }
  };
  const limits = {
    timeoutMs: limitValue(options.limits?.timeoutMs, DEFAULT_TIMEOUT_MS),
    memoryBytes: limitValue(options.limits?.memoryBytes, DEFAULT_MEMORY_BYTES),
  };

  const request = (rawHtml: string, renderOptions: RenderOptions | undefined) => ({
    rawHtml,
    componentBundleJs: options.components ?? "",
    stateJson: renderOptions?.state ? JSON.stringify(renderOptions.state) : defaultStateJson,
    limits,
    artifact: options.artifact !== undefined,
  });

  return {
    render(rawHtml, renderOptions) {
      warnUnmanifested(rawHtml);
      return call(exports, request(rawHtml, renderOptions), false).html;
    },
    renderProfiled(rawHtml, renderOptions) {
      warnUnmanifested(rawHtml);
      const response = call(exports, { ...request(rawHtml, renderOptions), profile: true }, true);
      return {
        html: response.html,
        profile: { host: response.host!, stages: response.profile ?? {} },
      };
    },
  };
}

/**
 * Pre-wires a component library: components, manifest, and optional wasm, with cached renderers,
 * `renderPage`, `head`, and `middleware.response`. Renderers are cached per `wasm` module.
 * On Node, import from `@wc-toolkit/ssr`, which loads the bundled wasm when `wasm` is omitted.
 */
export const createPreset = createPresetWith(createSsr);

/**
 * Compiles component source to an artifact for `createSsr({ artifact })`. Runs in the wasm
 * module, so it needs the same `wasm` option as `createSsr`. Compile errors throw `SsrError`.
 */
export async function compileComponents(options: { wasm: SsrOptions["wasm"]; components: string }): Promise<Uint8Array> {
  if (options.wasm === undefined) {
    throw new SsrError("`wasm` is required to compile components on this runtime.");
  }
  const exports = await instantiate(await options.wasm);
  const compiled = callEnvelope(exports, "wc_compile_artifact", options.components);
  if (!compiled.ok) throw new SsrError(compiled.message);
  return compiled.bytes;
}

type EnvelopeExport = "wc_compile_artifact" | "wc_load_artifact" | "wc_load_manifest";

/** Calls a wasm function that returns a status byte then a payload, and frees the reply. */
function callEnvelope(
  exports: WasmExports,
  name: EnvelopeExport,
  input: Uint8Array | string,
): { ok: true; bytes: Uint8Array; message: "" } | { ok: false; message: string } {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const inputPtr = exports.wc_alloc(bytes.length);
  new Uint8Array(exports.memory.buffer, inputPtr, bytes.length).set(bytes);
  const packed = exports[name](inputPtr, bytes.length);
  exports.wc_free(inputPtr, bytes.length);

  const outputPtr = Number(packed >> 32n);
  const outputLen = Number(packed & 0xffffffffn);
  const reply = new Uint8Array(exports.memory.buffer, outputPtr, outputLen).slice();
  exports.wc_free(outputPtr, outputLen);

  const status = reply[0];
  const payload = reply.subarray(1);
  if (status === 0) return { ok: true, bytes: payload.slice(), message: "" };
  return { ok: false, message: new TextDecoder().decode(payload) };
}

const CUSTOM_ELEMENT_TAG = /<([a-z][a-z0-9]*-[a-z0-9-]*)/g;

/** The tag names in a manifest, or `undefined` when there is none. An unparseable manifest is left to the wasm to report. */
function manifestTagNames(manifestJson: string): Set<string> | undefined {
  if (manifestJson === "") return undefined;
  try {
    return new Set(Object.keys(JSON.parse(manifestJson)));
  } catch {
    return undefined;
  }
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
