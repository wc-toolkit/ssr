// Builds the renderer wasm with the shim's bytecode embedded. Two passes:
//   1. Build the module. Its `wc_compile_shim` export compiles the shim.
//   2. Use that export to write the bytecode files, then build again with them embedded.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compileShimBytecode, SHIM_BYTECODE_FILES } from "./shim-bytecode.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const wasmPath = fileURLToPath(new URL("../target/wasm32-wasip1/release/wc_ssr_wasm.wasm", import.meta.url));
const outDir = fileURLToPath(new URL("../crates/wc-ssr-wasm/precompiled/", import.meta.url));
const cargo = ["build", "-p", "wc-ssr-wasm", "--target", "wasm32-wasip1", "--release"];

execFileSync("cargo", cargo, { cwd: root, stdio: "inherit" });
const bytecode = await compileShimBytecode(readFileSync(wasmPath));
bytecode.forEach((bytes, tier) => writeFileSync(`${outDir}${SHIM_BYTECODE_FILES[tier]}`, bytes));
execFileSync("cargo", cargo, { cwd: root, stdio: "inherit" });
