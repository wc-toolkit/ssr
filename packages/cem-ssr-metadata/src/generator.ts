import * as tsAst from "typescript/ast";
import * as is from "typescript/ast/is";
import {
  detectCustomElementRegistrations,
  type ClassFragment,
  type FileContext,
  type ManifestFragment,
  type Plugin,
} from "@wc-toolkit/cem-generator";
import { inheritsFrom } from "@wc-toolkit/cem-generator-utils";
import { analyzeClass, isStencilComponent, stencilComponentTag, type Host, type Node } from "./rules.js";
import type { SsrMetadata } from "./types.js";

export const PLUGIN_NAME = "ssr-metadata";

const ELEMENT_BASES = new Set(["HTMLElement", "LitElement", "FASTElement"]);

/**
 * The cem-generator's TypeScript 7 and its checker. Base classes are resolved through the
 * checker, so a class that extends a base in another file is recognized.
 */
function generatorHost(context: FileContext): Host {
  return {
    ts: { ...tsAst, ...is } as unknown as Host["ts"],
    text: (node: Node) => node.getText(),
    children: (node: Node, visit: (child: Node) => void) => {
      node.forEachChild(visit);
    },
    decorators: (node: Node) => decoratorsOf(node),
    sourceFile: () => context.sourceFile,
    baseNames: (cls: Node) => {
      const names: string[] = [];
      // The matcher records each base and returns false, so inheritsFrom walks the whole chain.
      inheritsFrom(cls, context.checker, ({ expression }: { expression: Node }) => {
        if (is.isIdentifier(expression)) names.push(expression.text);
        else if (is.isPropertyAccessExpression(expression)) names.push(expression.name.text);
        return false;
      });
      return names;
    },
  };
}

/** The decorators in a node's modifiers, as `ts.getDecorators` returns them. */
function decoratorsOf(node: Node): readonly Node[] | undefined {
  const decorators = (node.modifiers ?? []).filter((modifier: Node) => is.isDecorator(modifier));
  return decorators.length > 0 ? decorators : undefined;
}

/** `declare class` declarations describe types from elsewhere and are not components. */
function isAmbient(node: tsAst.ClassDeclaration): boolean {
  return (node.modifiers ?? []).some((modifier: Node) => modifier.kind === tsAst.SyntaxKind.DeclareKeyword);
}

/** Tags from `ClassName.define({ name: "tag" })` (FAST), keyed by class name. */
function fastDefinitions(sourceFile: tsAst.SourceFile): Map<string, string> {
  const tags = new Map<string, string>();
  sourceFile.forEachChild(function visit(node: tsAst.Node) {
    if (is.isExpressionStatement(node) && is.isCallExpression(node.expression)) {
      const call = node.expression;
      const callee = call.expression;
      const [options] = call.arguments;
      if (
        is.isPropertyAccessExpression(callee) &&
        callee.name.text === "define" &&
        is.isIdentifier(callee.expression) &&
        options &&
        is.isObjectLiteralExpression(options)
      ) {
        for (const property of options.properties) {
          if (
            is.isPropertyAssignment(property) &&
            is.isIdentifier(property.name) &&
            property.name.text === "name" &&
            is.isStringLiteral(property.initializer)
          ) {
            tags.set(callee.expression.text, property.initializer.text);
          }
        }
      }
    }
  });
  return tags;
}

export function ssrMetadataPlugin(): Plugin {
  return {
    name: PLUGIN_NAME,

    shouldAnalyze(sourceText: string) {
      return /extends\s+|@Component|\.define\s*\(|customElements\s*\./.test(sourceText);
    },

    onFile(context: FileContext): ManifestFragment {
      const fragment: ManifestFragment = {};
      // The published cem-generator and utils declare their types against TypeScript 6. Their
      // nodes are cast here, at the boundary, until those packages move to TypeScript 7.
      const registered = detectCustomElementRegistrations(context.sourceFile as never);
      const fastTags = fastDefinitions(context.sourceFile as unknown as tsAst.SourceFile);
      const host = generatorHost(context);

      (context.sourceFile as unknown as Node).forEachChild((node: Node) => {
        if (!is.isClassDeclaration(node) || !node.name || isAmbient(node)) return;
        const className = node.name.text;
        const isElement =
          registered.has(className) ||
          fastTags.has(className) ||
          isStencilComponent(host, node) ||
          host.baseNames(node).some((name) => ELEMENT_BASES.has(name));
        if (!isElement) return;

        const metadata: SsrMetadata = analyzeClass(host, node);
        const stencilTag = stencilComponentTag(host, node);
        const fields: Partial<ClassFragment> & Record<string, unknown> = {
          name: className,
          "x-ssr": metadata,
        };
        if (stencilTag) fields.tagName = stencilTag;
        else if (fastTags.has(className)) fields.tagName = fastTags.get(className);
        fragment[className] = fields as ClassFragment;
      });

      return fragment;
    },

    afterManifest(manifest) {
      const definedTags = new Set<string>();
      for (const module of manifest.modules) {
        for (const declaration of module.declarations) {
          if (declaration.tagName) definedTags.add(declaration.tagName);
        }
      }

      // x-ssr is already on each declaration from onFile; replace it once tags are known.
      const replaceByDeclaration: Record<string, Partial<ClassFragment>> = {};
      for (const module of manifest.modules) {
        for (const declaration of module.declarations) {
          const metadata = (declaration as Record<string, unknown>)["x-ssr"] as SsrMetadata | undefined;
          if (!metadata) continue;
          replaceByDeclaration[`${module.path}#${declaration.name}`] = {
            "x-ssr": {
              ...metadata,
              dependencies: metadata.dependencies.filter(
                (tag) => tag !== declaration.tagName && definedTags.has(tag),
              ),
              // A declared slot means the component may depend on its children, and it covers
              // library helpers that the source scan cannot see.
              needsLightDomChildren: metadata.needsLightDomChildren || (declaration.slots?.length ?? 0) > 0,
            },
          } as Partial<ClassFragment>;
        }
      }
      return { replaceByDeclaration };
    },
  };
}

export default ssrMetadataPlugin;
