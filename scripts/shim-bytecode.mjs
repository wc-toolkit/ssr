// Compiles the shim to QuickJS bytecode with the wasm module's own `wc_compile_shim` export.
// Bytecode depends on the exact engine build, so it must come from the same wasm.

// The compile path makes no OS calls, so the WASI imports can be stubs that succeed.
const stubWasi = new Proxy({}, { get: () => () => 0 });

export async function compileShimBytecode(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, { wasi_snapshot_preview1: stubWasi });
  const { memory, wc_compile_shim, wc_free } = instance.exports;
  return [0, 1].map((fullTier) => {
    const packed = wc_compile_shim(fullTier);
    const ptr = Number(packed >> 32n);
    const len = Number(packed & 0xffffffffn);
    const bytes = new Uint8Array(memory.buffer, ptr, len).slice();
    wc_free(ptr, len);
    if (len === 0) throw new Error(`shim ${fullTier ? "full" : "minimal"} compiled to no bytecode`);
    return bytes;
  });
}

export const SHIM_BYTECODE_FILES = ["shim-minimal.qjsc", "shim-full.qjsc"];
