import type { Module, Package } from "custom-elements-manifest/schema.js";
import type { Plugin } from "@custom-elements-manifest/analyzer";
import { analyzeClass, stencilComponentTag } from "./analyze.js";
import type { SsrMetadata } from "./types.js";

export const PLUGIN_NAME = "cem-plugin-ssr-metadata";

interface ElementDeclaration {
  kind?: string;
  name?: string;
  tagName?: string;
  customElement?: boolean;
  slots?: unknown[];
  "x-ssr"?: SsrMetadata;
}

/** Records the tag from `ClassName.define({ name: "tag-name", ... })` (FAST). */
function recordFastDefinition(
  ts: Parameters<NonNullable<Plugin["analyzePhase"]>>[0]["ts"],
  call: import("typescript").CallExpression,
  tagsByModule: WeakMap<Module, Map<string, string>>,
  module: Module,
): void {
  const callee = call.expression;
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "define") return;
  if (!ts.isIdentifier(callee.expression)) return;
  const [options] = call.arguments;
  if (!options || !ts.isObjectLiteralExpression(options)) return;
  for (const property of options.properties) {
    if (
      ts.isPropertyAssignment(property) &&
      ts.isIdentifier(property.name) &&
      property.name.text === "name" &&
      ts.isStringLiteral(property.initializer)
    ) {
      const tags = tagsByModule.get(module) ?? new Map<string, string>();
      tagsByModule.set(module, tags);
      tags.set(callee.expression.text, property.initializer.text);
    }
  }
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
  const tagsByModule = new WeakMap<Module, Map<string, string>>();

  return {
    name: PLUGIN_NAME,

    analyzePhase({ ts, node, moduleDoc }) {
      const module = moduleDoc as Module;
      if (ts.isCallExpression(node)) {
        recordFastDefinition(ts, node, tagsByModule, module);
        return;
      }
      if (!ts.isClassDeclaration(node) || !node.name) return;
      const classes = analysisByModule.get(module) ?? new Map<string, SsrMetadata>();
      analysisByModule.set(module, classes);
      classes.set(node.name.text, analyzeClass(ts, node));
      const stencilTag = stencilComponentTag(ts, node);
      if (stencilTag) {
        const tags = tagsByModule.get(module) ?? new Map<string, string>();
        tagsByModule.set(module, tags);
        tags.set(node.name.text, stencilTag);
      }
    },

    packageLinkPhase({ customElementsManifest }: { customElementsManifest: Package }) {
      const modules = customElementsManifest.modules;
      // FAST (`Class.define({ name })`) and Stencil (`@Component({ tag })`) do not go through
      // customElements.define, so the analyzer leaves their tagName unset. Fill it in here.
      for (const module of modules) {
        const tags = tagsByModule.get(module);
        if (!tags) continue;
        for (const declaration of (module.declarations ?? []) as ElementDeclaration[]) {
          const tag = declaration.name ? tags.get(declaration.name) : undefined;
          if (declaration.kind === "class" && tag && !declaration.tagName) {
            declaration.tagName = tag;
            declaration.customElement = true;
          }
        }
      }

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
            // A declared slot means the component may depend on its children, and it covers
            // library helpers that the source scan cannot see.
            needsLightDomChildren: metadata.needsLightDomChildren || (declaration.slots?.length ?? 0) > 0,
          };
        }
      }
    },
  };
}

export { ssrMetadataPlugin };
