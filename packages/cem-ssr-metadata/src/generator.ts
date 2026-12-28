import {
  detectCustomElementRegistrations,
  getJSDocInfo,
  type ClassFragment,
  type FileContext,
  type ManifestFragment,
  type Plugin,
  type TypeScriptApi,
} from "@wc-toolkit/cem-generator";
import { inheritsFrom } from "@wc-toolkit/cem-generator-utils";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { reduceManifest, writeReducedManifest } from "./reduce.js";
import {
  analyzeClass,
  FULL_DOM_FRAMEWORK_PACKAGES,
  frameworkElements,
  inheritMetadata,
  isStencilComponent,
  manualDomComplexity,
  stencilComponentTag,
  type FrameworkElements,
  type Host,
  type Node,
} from "./rules.js";
import type { SsrMetadata, SsrMetadataPluginOptions } from "./types.js";

export const PLUGIN_NAME = "ssr-metadata";

const ELEMENT_BASES = new Set(["HTMLElement", "LitElement", "FASTElement"]);

const SCRIPT_MODULE = /\.[cm]?[jt]sx?$/;

const FRAMEWORK_IMPORT = new RegExp(`from\\s+["'](${FULL_DOM_FRAMEWORK_PACKAGES.join("|")})(/|["'])`);

/**
 * The TypeScript API that built the program (`context.typescript`). Base classes are resolved
 * through the checker, so a class that extends a base in another file is recognized.
 */
function generatorHost(context: FileContext): Host {
  const api = context.typescript;
  return {
    ts: api as unknown as Host["ts"],
    text: (node: Node) => node.getText(),
    children: (node: Node, visit: (child: Node) => void) => {
      node.forEachChild(visit);
    },
    decorators: (node: Node) => decoratorsOf(api, node),
    sourceFile: (node: Node) => node.getSourceFile(),
    jsDocTags: (node: Node) => getJSDocInfo(node).tags,
    baseNames: (cls: Node) => {
      const names: string[] = [];
      // The matcher records each base and returns false, so inheritsFrom walks the whole chain.
      inheritsFrom(cls, context.checker, ({ expression }) => {
        if (api.isIdentifier(expression)) names.push(expression.text);
        else if (api.isPropertyAccessExpression(expression)) names.push(expression.name.text);
        return false;
      });
      return names;
    },
  };
}

/** Metadata per class declaration, so a base shared by several subclasses is analyzed once. */
const metadataByClass = new WeakMap<Node, SsrMetadata>();

/**
 * A class's metadata with its base's merged in. The base can be declared in another file; the
 * checker resolves it. The class's own metadata is cached before its base is read, so a cycle
 * ends at the class's own metadata instead of recursing.
 */
function metadataOf(context: FileContext, host: Host, cls: Node): SsrMetadata {
  const cached = metadataByClass.get(cls);
  if (cached) return cached;
  const own = analyzeClass(host, cls);
  metadataByClass.set(cls, own);
  const base = baseClassOf(context, cls);
  const merged = base ? inheritMetadata(own, metadataOf(context, host, base)) : own;
  const manual = manualDomComplexity(host, cls);
  const metadata = manual ? { ...merged, domComplexity: manual } : merged;
  metadataByClass.set(cls, metadata);
  return metadata;
}

/** The class a declaration extends, when the program declares it (in any file). */
function baseClassOf(context: FileContext, cls: Node): Node | undefined {
  const api = context.typescript;
  const extendsClause = (cls.heritageClauses ?? []).find(
    (clause: Node) => clause.token === api.SyntaxKind.ExtendsKeyword,
  );
  const expression = extendsClause?.types[0]?.expression;
  if (!expression) return undefined;
  let symbol = context.checker.getSymbolAtLocation(expression);
  // An imported base is an alias for the class declared in another file.
  const isImport = symbol?.declarations?.some(
    (declaration: Node) =>
      api.isImportSpecifier(declaration) || api.isImportClause(declaration) || api.isNamespaceImport(declaration),
  );
  if (isImport && symbol) symbol = context.checker.getAliasedSymbol(symbol);
  // Declarations come back as handles; resolving one gives the node, in whichever file declares it.
  const handle = symbol?.declarations?.find((declaration: Node) => api.isClassDeclaration(declaration));
  return handle?.resolve();
}

/** The decorators in a node's modifiers, as `ts.getDecorators` returns them. */
function decoratorsOf(api: TypeScriptApi, node: Node): readonly Node[] | undefined {
  const decorators = (node.modifiers ?? []).filter((modifier: Node) => api.isDecorator(modifier));
  return decorators.length > 0 ? decorators : undefined;
}

/** `declare class` declarations describe types from elsewhere and are not components. */
function isAmbient(api: TypeScriptApi, node: Node): boolean {
  return (node.modifiers ?? []).some((modifier: Node) => modifier.kind === api.SyntaxKind.DeclareKeyword);
}

/** Tags from `ClassName.define({ name: "tag" })` (FAST), keyed by class name. */
function fastDefinitions(api: TypeScriptApi, sourceFile: FileContext["sourceFile"]): Map<string, string> {
  const tags = new Map<string, string>();
  sourceFile.forEachChild(function visit(node: Node) {
    if (api.isExpressionStatement(node) && api.isCallExpression(node.expression)) {
      const call = node.expression;
      const callee = call.expression;
      const [options] = call.arguments;
      if (
        api.isPropertyAccessExpression(callee) &&
        callee.name.text === "define" &&
        api.isIdentifier(callee.expression) &&
        options &&
        api.isObjectLiteralExpression(options)
      ) {
        for (const property of options.properties) {
          if (
            api.isPropertyAssignment(property) &&
            api.isIdentifier(property.name) &&
            property.name.text === "name" &&
            api.isStringLiteral(property.initializer)
          ) {
            tags.set(callee.expression.text, property.initializer.text);
          }
        }
      }
    }
  });
  return tags;
}

export function ssrMetadataGeneratorPlugin(options: SsrMetadataPluginOptions = {}): Plugin {
  const frameworkByFile = new Map<string, FrameworkElements>();

  return {
    name: PLUGIN_NAME,

    shouldAnalyze(sourceText: string) {
      return (
        /extends\s+|@Component|\.define\s*\(|customElements\s*\.|\bregister\s*\(|\bcustomElement\s*\(/.test(sourceText) ||
        FRAMEWORK_IMPORT.test(sourceText)
      );
    },

    onFile(context: FileContext): ManifestFragment {
      const fragment: ManifestFragment = {};
      const api = context.typescript;
      const registered = detectCustomElementRegistrations(context.sourceFile);
      const fastTags = fastDefinitions(api, context.sourceFile);
      const host = generatorHost(context);

      const framework = frameworkElements(host, context.sourceFile);
      if (framework) {
        frameworkByFile.set(context.sourceFile.fileName, framework);
        if (framework.unresolved > 0) {
          console.warn(
            `${PLUGIN_NAME}: ${context.sourceFile.fileName} defines ${framework.unresolved} custom element(s) with a tag that is not a string literal, so they get no SSR entry. Add their entries by hand.`,
          );
        }
      }

      context.sourceFile.forEachChild((node) => {
        if (!api.isClassDeclaration(node) || !node.name || isAmbient(api, node)) return;
        const className = node.name.text;
        const isElement =
          registered.has(className) ||
          fastTags.has(className) ||
          isStencilComponent(host, node) ||
          host.baseNames(node).some((name) => ELEMENT_BASES.has(name));
        if (!isElement) return;

        const metadata: SsrMetadata = metadataOf(context, host, node);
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
              dependencies: metadata.dependencies.filter((tag) => tag !== declaration.tagName && definedTags.has(tag)),
              // A declared slot means the component may depend on its children, and it covers
              // library helpers that the source scan cannot see.
              needsLightDomChildren: metadata.needsLightDomChildren || (declaration.slots?.length ?? 0) > 0,
            },
          } as Partial<ClassFragment>;
        }
      }
      return { replaceByDeclaration };
    },

    afterGenerate(cem) {
      const manifest = reduceManifest(cem);
      const definedTags = new Set<string>();
      for (const module of cem.modules) {
        for (const declaration of module.declarations ?? []) {
          if (declaration.tagName) definedTags.add(declaration.tagName);
        }
      }
      for (const { tags } of frameworkByFile.values()) for (const tag of tags) definedTags.add(tag);

      // A declaration from a file type this plugin doesn't parse (.svelte, .vue, and so on) comes from
      // another cem-generator plugin, which gives it a tag and a path. Those components are compiled
      // to custom elements by their framework's runtime, so they get the full tier. Their markup
      // supplies the dependencies, since this plugin does not read the source.
      const pending: { tag: string; metadata: SsrMetadata }[] = [];
      for (const { tags, metadata } of frameworkByFile.values()) {
        for (const tag of tags) pending.push({ tag, metadata });
      }
      for (const module of cem.modules) {
        if (SCRIPT_MODULE.test(module.path)) continue;
        for (const declaration of module.declarations ?? []) {
          if (!declaration.tagName) continue;
          pending.push({
            tag: declaration.tagName,
            metadata: {
              framework: "vanilla",
              domComplexity: "full",
              dependencies: markupTags(readSource(module.path)),
              needsLightDomChildren: false,
              needsAncestorStack: false,
            },
          });
        }
      }
      for (const { tag, metadata } of pending) {
        if (Object.hasOwn(manifest, tag)) continue;
        manifest[tag] = {
          ...metadata,
          dependencies: metadata.dependencies.filter((dependency) => dependency !== tag && definedTags.has(dependency)),
        };
      }
      writeReducedManifest(options.output, manifest);
      for (const module of cem.modules) {
        for (const declaration of module.declarations ?? []) {
          delete (declaration as Record<string, unknown>)["x-ssr"];
        }
      }
    },
  };
}

/** Custom element tags in markup, such as a Svelte template. */
function markupTags(source: string): string[] {
  return [...new Set([...source.matchAll(/<([a-z][a-z0-9]*-[a-z0-9-]*)/g)].map((match) => match[1]))];
}

/** A file's text, relative to the working directory, or "" when it can't be read. */
function readSource(path: string): string {
  try {
    return readFileSync(resolve(path), "utf8");
  } catch {
    return "";
  }
}

export default ssrMetadataGeneratorPlugin;
export { ssrMetadataGeneratorPlugin as ssrMetadataPlugin };
