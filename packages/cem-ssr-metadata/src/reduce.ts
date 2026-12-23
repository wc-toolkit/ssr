import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { SsrMetadata } from "./types.js";

export interface ReducedDeclaration {
  tagName: string;
  "x-ssr": SsrMetadata;
}

export interface ReducedManifest {
  schemaVersion: string;
  modules: { declarations: ReducedDeclaration[] }[];
}

export const DEFAULT_OUTPUT = "./ssr-manifest.json";

/**
 * Builds the SSR manifest from declarations that have a tag and `x-ssr`. Tagged declarations
 * without `x-ssr` are left out, because the renderer renders only the elements a manifest lists.
 */
export function reduceDeclarations(declarations: ReducedDeclaration[]): ReducedManifest {
  return { schemaVersion: "1.0.0", modules: [{ declarations }] };
}

/**
 * Keeps only what the renderer reads from a Custom Elements Manifest: each element's `tagName`
 * and `x-ssr`.
 */
export function reduceManifest(manifest: { modules?: { declarations?: unknown[] }[] }): ReducedManifest {
  const declarations: ReducedDeclaration[] = [];
  for (const module of manifest.modules ?? []) {
    for (const declaration of (module.declarations ?? []) as { tagName?: string; "x-ssr"?: SsrMetadata }[]) {
      if (declaration.tagName && declaration["x-ssr"]) {
        declarations.push({ tagName: declaration.tagName, "x-ssr": declaration["x-ssr"] });
      }
    }
  }
  return reduceDeclarations(declarations);
}

/** Writes the SSR manifest to `output`, or does nothing when `output` is `false`. */
export function writeReducedManifest(output: string | false | undefined, manifest: ReducedManifest): void {
  if (output === false) return;
  const file = resolve(output ?? DEFAULT_OUTPUT);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}
