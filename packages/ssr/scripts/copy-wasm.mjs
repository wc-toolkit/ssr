import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../../../target/wasm32-wasip1/release/ssr_wasm.wasm", import.meta.url));
const target = fileURLToPath(new URL("../dist/ssr_wasm.wasm", import.meta.url));

await mkdir(fileURLToPath(new URL("../dist/", import.meta.url)), { recursive: true });
await copyFile(source, target);
