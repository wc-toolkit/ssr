// Just enough of wasi_snapshot_preview1 for the renderer. The renderer only
// needs randomness, a clock, and stderr output; everything else reports "no
// such file or directory" or succeeds as a no-op.

const ERRNO_SUCCESS = 0;
const ERRNO_BADF = 8;
const MONOTONIC_CLOCK = 1;

export type WasiImports = Record<string, (...args: number[]) => number>;

export function createWasiImports(getMemory: () => WebAssembly.Memory): WasiImports {
  const view = () => new DataView(getMemory().buffer);
  const bytes = () => new Uint8Array(getMemory().buffer);

  return {
    random_get(buffer: number, length: number): number {
      crypto.getRandomValues(bytes().subarray(buffer, buffer + length));
      return ERRNO_SUCCESS;
    },
    clock_time_get(clockId: number, _precision: bigint | number, timePtr: number): number {
      // Clock 1 is monotonic. It uses performance.now() so the renderer's profiler can
      // time stages below a millisecond; the wall clock keeps Date.now().
      const nanos =
        clockId === MONOTONIC_CLOCK && typeof performance !== "undefined"
          ? BigInt(Math.round(performance.now() * 1_000_000))
          : BigInt(Date.now()) * 1_000_000n;
      view().setBigUint64(timePtr, nanos, true);
      return ERRNO_SUCCESS;
    },
    fd_write(fd: number, iovs: number, iovsLength: number, writtenPtr: number): number {
      const memory = view();
      const decoder = new TextDecoder();
      let written = 0;
      let text = "";
      for (let i = 0; i < iovsLength; i++) {
        const base = iovs + i * 8;
        const ptr = memory.getUint32(base, true);
        const len = memory.getUint32(base + 4, true);
        text += decoder.decode(bytes().subarray(ptr, ptr + len));
        written += len;
      }
      if (text && (fd === 1 || fd === 2)) {
        (fd === 2 ? console.error : console.log)(text.replace(/\n$/, ""));
      }
      memory.setUint32(writtenPtr, written, true);
      return ERRNO_SUCCESS;
    },
    environ_sizes_get(countPtr: number, sizePtr: number): number {
      view().setUint32(countPtr, 0, true);
      view().setUint32(sizePtr, 0, true);
      return ERRNO_SUCCESS;
    },
    environ_get(): number {
      return ERRNO_SUCCESS;
    },
    fd_close(): number {
      return ERRNO_SUCCESS;
    },
    fd_fdstat_get(): number {
      return ERRNO_BADF;
    },
    fd_prestat_get(): number {
      return ERRNO_BADF;
    },
    fd_prestat_dir_name(): number {
      return ERRNO_BADF;
    },
    fd_seek(): number {
      return ERRNO_BADF;
    },
    proc_exit(code: number): never {
      throw new Error(`wc-ssr wasm exited with code ${code}`);
    },
  };
}
