import type { Module, Package } from "custom-elements-manifest/schema.js";
import type { Plugin } from "@custom-elements-manifest/analyzer";
import { reduceDeclarations, writeReducedManifest, type ReducedDeclaration } from "./reduce.js";
import { analyzeClass, frameworkElements, stencilComponentTag, type FrameworkElements, type Host, type Node } from "./rules.js";
import type { SsrMetadata, SsrMetadataPluginOptions } from "./types.js";

export const PLUGIN_NAME = "cem-plugin-ssr-metadata";

interface ElementDeclaration {
  kind?: string;
  name?: string;
  tagName?: string;
  customElement?: boolean;
  slots?: unknown[];
}

type AnalyzerTypeScript = Parameters<NonNullable<Plugin["analyzePhase"]>>[0]["ts"];

/**
 * The CEM analyzer's TypeScript and its single file. Base classes are read from the heritage
 * clause only: a class that extends a base in another file is not seen through it. The
 * generator entry resolves those across files.
 */
export function analyzerHost(ts: AnalyzerTypeScript): Host {
  return {
    ts: ts as unknown as Host["ts"],
    text: (node: Node) => node.getText(),
    children: (node: Node, visit: (child: Node) => void) => {
      ts.forEachChild(node, visit);
    },
    decorators: (node: Node) => ts.getDecorators(node),
    sourceFile: (node: Node) => node.getSourceFile(),
    baseNames: (cls: Node) => {
      const names: string[] = [];
      for (const clause of cls.heritageClauses ?? []) {
        if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
        for (const heritage of clause.types) {
          const expression = heritage.expression;
          if (ts.isIdentifier(expression)) names.push(expression.text);
          else if (ts.isPropertyAccessExpression(expression)) names.push(expression.name.text);
        }
      }
      return names;
    },
    jsDocTags: (node: Node) =>
      ts.getJSDocTags(node).map((tag) => ({
        tagName: tag.tagName.text,
        text: typeof tag.comment === "string" ? tag.comment : (ts.getTextOfJSDocComment(tag.comment) ?? ""),
      })),
  };
}

/** Records the tag from `ClassName.define({ name: "tag-name", ... })` (FAST). */
function recordFastDefinition(
  ts: AnalyzerTypeScript,
  call: Node,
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
 * Writes the SSR manifest, which holds `x-ssr` metadata for each custom element. The
 * Custom Elements Manifest itself is left unchanged.
 *
 * Analysis runs per class in `analyzePhase`. The tag name comes from a
 * `customElements.define()` call, which the analyzer resolves after module linking,
 * so the manifest is written in `packageLinkPhase`, once every tag is known. That
 * phase also prunes dependencies to tags defined in the manifest.
 */
/**
 * Records the elements a framework file defines without a class (see `frameworkElements`). The
 * file's result is computed once, the first time one of its calls is analyzed.
 */
function recordFrameworkElements(
  ts: AnalyzerTypeScript,
  call: Node,
  byModule: WeakMap<Module, Map<string, SsrMetadata>>,
  resultByFile: WeakMap<Node, FrameworkElements | undefined>,
  module: Module,
): void {
  const sourceFile = call.getSourceFile();
  if (!resultByFile.has(sourceFile)) {
    const result = frameworkElements(analyzerHost(ts), sourceFile);
    resultByFile.set(sourceFile, result);
    if (result && result.unresolved > 0) {
      console.warn(
        `${PLUGIN_NAME}: ${sourceFile.fileName} defines ${result.unresolved} custom element(s) with a tag that is not a string literal, so they get no SSR entry. Add their entries by hand.`,
      );
    }
  }
  const result = resultByFile.get(sourceFile);
  if (!result) return;
  const elements = byModule.get(module) ?? new Map<string, SsrMetadata>();
  byModule.set(module, elements);
  for (const tag of result.tags) elements.set(tag, result.metadata);
}

export function ssrMetadataAnalyzerPlugin(options: SsrMetadataPluginOptions = {}): Plugin {
  const analysisByModule = new WeakMap<Module, Map<string, SsrMetadata>>();
  const tagsByModule = new WeakMap<Module, Map<string, string>>();
  const frameworkByModule = new WeakMap<Module, Map<string, SsrMetadata>>();
  const frameworkByFile = new WeakMap<Node, FrameworkElements | undefined>();

  return {
    name: PLUGIN_NAME,

    analyzePhase({ ts, node, moduleDoc }) {
      const module = moduleDoc as Module;
      if (ts.isCallExpression(node)) {
        recordFastDefinition(ts, node, tagsByModule, module);
        recordFrameworkElements(ts, node, frameworkByModule, frameworkByFile, module);
        return;
      }
      if (!ts.isClassDeclaration(node) || !node.name) return;
      const host = analyzerHost(ts);
      const classes = analysisByModule.get(module) ?? new Map<string, SsrMetadata>();
      analysisByModule.set(module, classes);
      classes.set(node.name.text, analyzeClass(host, node));
      const stencilTag = stencilComponentTag(host, node);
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
        for (const tag of frameworkByModule.get(module)?.keys() ?? []) definedTags.add(tag);
      }

      const ssrDeclarations: ReducedDeclaration[] = [];
      for (const module of modules) {
        const classes = analysisByModule.get(module);
        if (!classes) continue;
        for (const declaration of (module.declarations ?? []) as ElementDeclaration[]) {
          if (declaration.kind !== "class" || !declaration.tagName || !declaration.name) continue;
          const metadata = classes.get(declaration.name);
          if (!metadata) continue;
          ssrDeclarations.push({
            tagName: declaration.tagName,
            "x-ssr": {
              ...metadata,
              dependencies: metadata.dependencies.filter((tag) => tag !== declaration.tagName && definedTags.has(tag)),
              // A declared slot means the component may depend on its children, and it covers
              // library helpers that the source scan cannot see.
              needsLightDomChildren: metadata.needsLightDomChildren || (declaration.slots?.length ?? 0) > 0,
            },
          });
        }
      }
      const classTags = new Set(ssrDeclarations.map((declaration) => declaration.tagName));
      for (const module of modules) {
        for (const [tagName, metadata] of frameworkByModule.get(module) ?? []) {
          if (classTags.has(tagName)) continue;
          ssrDeclarations.push({
            tagName,
            "x-ssr": {
              ...metadata,
              dependencies: metadata.dependencies.filter((tag) => tag !== tagName && definedTags.has(tag)),
            },
          });
        }
      }
      writeReducedManifest(options.output, reduceDeclarations(ssrDeclarations));
    },
  };
}

export default ssrMetadataAnalyzerPlugin;
export { ssrMetadataAnalyzerPlugin as ssrMetadataPlugin };
