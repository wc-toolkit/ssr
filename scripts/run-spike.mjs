import { readFileSync } from "node:fs";
import { WASI } from "node:wasi";

const [wasmPath] = process.argv.slice(2);
const wasi = new WASI({ version: "preview1", stdin: 0, stdout: 1, stderr: 2 });
const module = new WebAssembly.Module(readFileSync(wasmPath));
const instance = new WebAssembly.Instance(module, wasi.getImportObject());
wasi.start(instance);
