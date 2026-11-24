import type { Module, Package } from "custom-elements-manifest/schema.js";
import type { Plugin } from "@custom-elements-manifest/analyzer";
import { analyzeClass } from "./analyze.js";
import type { SsrMetadata } from "./types.js";

export const PLUGIN_NAME = "cem-plugin-ssr-metadata";

interface ElementDeclaration {
  kind?: string;
  name?: string;
  tagName?: string;
  "x-ssr"?: SsrMetadata;
}

/**
 * Adds `x-ssr` metadata to each custom element class declaration.
 *
 * Analysis runs per class in `analyzePhase`. The tag name comes from a
 * `customElements.define()` call, which the analyzer resolves after module linking,
 * so the metadata is attached in `packageLinkPhase`, once every tag is known. That
 * phase also prunes dependencies to tags defined in the manifest.
 */
export default function ssrMetadataPlugin(): Plugin {
  const analysisByModule = new WeakMap<Module, Map<string, SsrMetadata>>();

  return {
    name: PLUGIN_NAME,

    analyzePhase({ ts, node, moduleDoc }) {
      if (!ts.isClassDeclaration(node) || !node.name) return;
      const module = moduleDoc as Module;
      const classes = analysisByModule.get(module) ?? new Map<string, SsrMetadata>();
      analysisByModule.set(module, classes);
      classes.set(node.name.text, analyzeClass(ts, node));
    },

    packageLinkPhase({ customElementsManifest }: { customElementsManifest: Package }) {
      const modules = customElementsManifest.modules;
      const definedTags = new Set<string>();
      for (const module of modules) {
        for (const declaration of (module.declarations ?? []) as ElementDeclaration[]) {
          if (declaration.tagName) definedTags.add(declaration.tagName);
        }
      }

      for (const module of modules) {
        const classes = analysisByModule.get(module);
        if (!classes) continue;
        for (const declaration of (module.declarations ?? []) as ElementDeclaration[]) {
          if (declaration.kind !== "class" || !declaration.tagName || !declaration.name) continue;
          const metadata = classes.get(declaration.name);
          if (!metadata) continue;
          declaration["x-ssr"] = {
            ...metadata,
            dependencies: metadata.dependencies.filter(
              (tag) => tag !== declaration.tagName && definedTags.has(tag),
            ),
          };
        }
      }
    },
  };
}

export { ssrMetadataPlugin };
