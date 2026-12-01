import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { compileComponents } from "./node.js";

export interface BuildArtifactOptions {
  /** The bundled component JavaScript: an IIFE that calls `customElements.define`. */
  input: string;
  /** Where to write the artifact. Missing parent directories are created. */
  output: string;
}

/**
 * Compiles a bundled component file to an artifact at build time. Load the file at startup
 * with `createSsr({ artifact })`. Returns the artifact's size in bytes. Node only.
 */
export async function buildArtifact(options: BuildArtifactOptions): Promise<number> {
  const components = await readFile(options.input, "utf8");
  const artifact = await compileComponents({ components });
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, artifact);
  return artifact.byteLength;
}
