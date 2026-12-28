import type { DomComplexity, Framework, SsrMetadata } from "./types.js";

/**
 * A TypeScript node from the host's binding. Typed loosely on purpose: the TypeScript 5 and
 * TypeScript 7 node types differ, and this package must not depend on either at compile time.
 */
export type Node = any;

/**
 * What the rules need from the host that runs them: the analyzer (TypeScript 5, single file)
 * or cem-generator (TypeScript 7, with the checker). The rules themselves are the same.
 */
export interface JsDocTag {
  tagName: string;
  text: string;
}

export interface Host {
  /** The host's TypeScript binding: its `isX` predicates and `SyntaxKind`. */
  readonly ts: Record<string, any>;
  text(node: Node): string;
  children(node: Node, visit: (child: Node) => void): void;
  decorators(node: Node): readonly Node[] | undefined;
  sourceFile(node: Node): Node;
  /** Names of the base classes of `cls`, nearest first. The analyzer sees only its own file. */
  baseNames(cls: Node): string[];
  /** JSDoc tags on a node, including custom tags such as `@ssr`. */
  jsDocTags(node: Node): readonly JsDocTag[];
}

type Ancestors = readonly Node[];
type Visitor = (node: Node, ancestors: Ancestors) => void;

const LIFECYCLE_METHODS = new Set(["connectedCallback", "willUpdate", "render"]);

const CLIENT_ONLY_APIS = new Set(["getContext"]);
const DOM_COMPLEXITIES = new Set<DomComplexity>(["minimal", "full", "client-only"]);

const FULL_DOM_APIS = new Set([
  "createElement",
  "querySelector",
  "querySelectorAll",
  "appendChild",
  "insertBefore",
  "closest",
]);

/** Packages whose runtime needs a real DOM tree, so their components can't run on the minimal tier. */
export const FULL_DOM_FRAMEWORK_PACKAGES = ["preact", "preact-custom-element", "solid-js", "solid-element", "svelte", "vue"];

const LIGHT_DOM_ON_THIS = new Set(["children", "childNodes", "querySelector"]);
const LIGHT_DOM_ANYWHERE = new Set(["assignedElements", "assignedNodes"]);
const ANCESTOR_ON_THIS = new Set(["closest", "parentElement", "parentNode"]);

const CUSTOM_ELEMENT_TAG = /<([a-z][a-z0-9]*-[a-z0-9-]*)/g;
const CUSTOM_ELEMENT_NAME = /^[a-z][a-z0-9]*-[a-z0-9-]*$/;
const WINDOW_DEFINED = /typeof\s+window\s*(!==|!=)\s*["']undefined["']/;
const WINDOW_UNDEFINED = /typeof\s+window\s*(===|==)\s*["']undefined["']/;

/** Methods whose bodies are inspected for DOM complexity and light DOM / ancestor use. */
function scannedMembers(h: Host, cls: Node): Node[] {
  return cls.members.filter((member: Node) => {
    if (h.ts.isConstructorDeclaration(member)) return true;
    return h.ts.isMethodDeclaration(member) && LIFECYCLE_METHODS.has(propertyName(h, member.name) ?? "");
  });
}

function propertyName(h: Host, name: Node): string | undefined {
  if (!name) return undefined;
  const t = h.ts;
  if (t.isIdentifier(name) || t.isStringLiteral(name) || t.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }
  return undefined;
}

/** The rightmost name of an identifier or property access (`a.b.c` -> `c`). */
function nameOf(h: Host, expression: Node): string | undefined {
  if (h.ts.isIdentifier(expression)) return expression.text;
  if (h.ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return undefined;
}

function walk(h: Host, root: Node, visit: Visitor, ancestors: Ancestors = []): void {
  visit(root, ancestors);
  const next = [...ancestors, root];
  h.children(root, (child) => {
    walk(h, child, visit, next);
  });
}

function isThis(h: Host, node: Node): boolean {
  return node.kind === h.ts.SyntaxKind.ThisKeyword;
}

export function detectFramework(h: Host, cls: Node): Framework {
  const bases = h.baseNames(cls);
  if (bases.includes("LitElement")) return "lit";
  if (bases.includes("FASTElement")) return "fast";
  if (stencilComponentDecorator(h, cls)) return "stencil";
  return "vanilla";
}

function stencilComponentNames(h: Host, cls: Node): Set<string> {
  const names = new Set<string>();
  const t = h.ts;
  for (const statement of h.sourceFile(cls).statements) {
    if (!t.isImportDeclaration(statement)) continue;
    if (!t.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== "@stencil/core") continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !t.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      if ((element.propertyName ?? element.name).text === "Component") names.add(element.name.text);
    }
  }
  return names;
}

function stencilComponentDecorator(h: Host, cls: Node): Node {
  const names = stencilComponentNames(h, cls);
  for (const decorator of h.decorators(cls) ?? []) {
    const expression = decorator.expression;
    if (
      h.ts.isCallExpression(expression) &&
      h.ts.isIdentifier(expression.expression) &&
      names.has(expression.expression.text)
    ) {
      return expression;
    }
  }
  return undefined;
}

export function isStencilComponent(h: Host, cls: Node): boolean {
  return stencilComponentDecorator(h, cls) !== undefined;
}

/** The tag from a Stencil `@Component({ tag: "..." })` decorator, if present. */
export function stencilComponentTag(h: Host, cls: Node): string | undefined {
  const options = stencilComponentDecorator(h, cls)?.arguments[0];
  if (!options || !h.ts.isObjectLiteralExpression(options)) return undefined;
  for (const property of options.properties) {
    if (h.ts.isPropertyAssignment(property) && propertyName(h, property.name) === "tag") {
      return stringValues(h, property.initializer)?.join("");
    }
  }
  return undefined;
}

function endsWithReturn(h: Host, statement: Node): boolean {
  if (h.ts.isReturnStatement(statement)) return true;
  if (h.ts.isBlock(statement)) {
    const last = statement.statements[statement.statements.length - 1];
    return last !== undefined && h.ts.isReturnStatement(last);
  }
  return false;
}

/**
 * A browser API use is guarded by an enclosing `if`, ternary, or `&&` testing a positive guard,
 * or by an earlier early return on a server guard in the same block.
 */
function isGuarded(h: Host, node: Node, ancestors: Ancestors, boundary: Node, api: string): boolean {
  const t = h.ts;
  const chain = [...ancestors, node];
  const boundaryIndex = chain.indexOf(boundary);
  for (let i = chain.length - 2; i >= Math.max(boundaryIndex, 0); i--) {
    const parent = chain[i];
    const child = chain[i + 1];
    if (t.isIfStatement(parent) && child === parent.thenStatement && isFeatureGuard(h.text(parent.expression), api)) {
      return true;
    }
    if (
      t.isConditionalExpression(parent) &&
      child === parent.whenTrue &&
      isFeatureGuard(h.text(parent.condition), api)
    ) {
      return true;
    }
    if (
      t.isBinaryExpression(parent) &&
      parent.operatorToken.kind === t.SyntaxKind.AmpersandAmpersandToken &&
      child === parent.right &&
      isFeatureGuard(h.text(parent.left), api)
    ) {
      return true;
    }
    if ((t.isBlock(parent) || t.isSourceFile(parent)) && earlyReturnBefore(h, parent, child)) {
      return true;
    }
  }
  return false;
}

/**
 * A positive guard: `typeof window !== 'undefined'`, a feature test for the API itself
 * (`typeof getContext !== 'undefined'`), or the Lit `!isServer` check.
 */
function isFeatureGuard(expression: string, api: string): boolean {
  const apiTest = new RegExp(`typeof\\s+${api}\\s*(!==|!=)\\s*["']undefined["']`);
  return WINDOW_DEFINED.test(expression) || apiTest.test(expression) || expression.trim() === "!isServer";
}

/** `typeof window === 'undefined'`, or Lit's `isServer` flag, which is true only in a server build. */
function isServerGuard(expression: string): boolean {
  return WINDOW_UNDEFINED.test(expression) || expression.trim() === "isServer";
}

function earlyReturnBefore(h: Host, container: Node, child: Node): boolean {
  const index = container.statements.indexOf(child);
  for (let i = 0; i < index; i++) {
    const statement = container.statements[i];
    if (
      h.ts.isIfStatement(statement) &&
      isServerGuard(h.text(statement.expression)) &&
      endsWithReturn(h, statement.thenStatement)
    ) {
      return true;
    }
  }
  return false;
}

/** True when the file imports a framework that needs the full DOM tier (Preact, Solid, Svelte, Vue). */
function importsFullDomFramework(h: Host, sourceFile: Node): boolean {
  const t = h.ts;
  return sourceFile.statements.some((statement: Node) => {
    if (!t.isImportDeclaration(statement) || !t.isStringLiteral(statement.moduleSpecifier)) return false;
    const specifier = statement.moduleSpecifier.text;
    return FULL_DOM_FRAMEWORK_PACKAGES.some((name) => specifier === name || specifier.startsWith(`${name}/`));
  });
}

export function classifyComplexity(h: Host, cls: Node, framework: Framework, needsAncestors: boolean): DomComplexity {
  const t = h.ts;
  let clientOnly = false;
  let fullDom = importsFullDomFramework(h, h.sourceFile(cls));

  for (const member of scannedMembers(h, cls)) {
    walk(h, member, (node, ancestors) => {
      // The operand of `typeof` is a feature test, not a use of the API.
      if (ancestors.length > 0 && t.isTypeOfExpression(ancestors[ancestors.length - 1])) return;
      if (
        t.isIdentifier(node) &&
        CLIENT_ONLY_APIS.has(node.text) &&
        !isGuarded(h, node, ancestors, member, node.text)
      ) {
        clientOnly = true;
      }
      if (t.isPropertyAccessExpression(node) && FULL_DOM_APIS.has(node.name.text)) {
        fullDom = true;
      }
    });
  }

  if (clientOnly) return "client-only";
  // The minimal shim has no DOM tree, and the lit, fast, and stencil runtimes need one
  // to render at all (verified: Lit throws "document is not defined" on the minimal tier).
  // Ancestor chains are built in the DOM, so components that read them need the full tier.
  if (fullDom || needsAncestors || framework !== "vanilla") return "full";
  return "minimal";
}

function templateText(h: Host, template: Node): string[] {
  if (h.ts.isNoSubstitutionTemplateLiteral(template)) return [template.text];
  return [template.head.text, ...template.templateSpans.map((span: Node) => span.literal.text)];
}

function stringValues(h: Host, expression: Node): string[] | undefined {
  const t = h.ts;
  if (t.isStringLiteral(expression)) return [expression.text];
  if (t.isNoSubstitutionTemplateLiteral(expression)) return [expression.text];
  if (t.isTemplateExpression(expression)) return templateText(h, expression);
  return undefined;
}

export function collectDependencies(h: Host, cls: Node): string[] {
  const t = h.ts;
  const tags = new Set<string>();
  const addMarkup = (texts: string[]) => {
    for (const value of texts) {
      for (const match of value.matchAll(CUSTOM_ELEMENT_TAG)) tags.add(match[1]);
    }
  };

  walk(h, cls, (node) => {
    if (t.isTaggedTemplateExpression(node) && nameOf(h, node.tag) === "html") {
      addMarkup(templateText(h, node.template));
    }
    if (t.isCallExpression(node) && nameOf(h, node.expression) === "createElement") {
      const [first] = node.arguments;
      const values = first ? stringValues(h, first) : undefined;
      for (const value of values ?? []) {
        if (CUSTOM_ELEMENT_NAME.test(value)) tags.add(value);
      }
    }
    if (
      t.isBinaryExpression(node) &&
      node.operatorToken.kind === t.SyntaxKind.EqualsToken &&
      t.isPropertyAccessExpression(node.left) &&
      node.left.name.text === "innerHTML"
    ) {
      const values = stringValues(h, node.right);
      if (values) addMarkup(values);
    }
  });

  return [...tags].sort();
}

// Standard DOM reads of the host's children. Scans the whole class, since reads often sit in
// template helpers or class fields. Library helpers that wrap these reads are not recognized
// here; declared slots (see the host plugins) cover those.
export function needsLightDomChildren(h: Host, cls: Node): boolean {
  let found = false;
  walk(h, cls, (node) => {
    if (!h.ts.isPropertyAccessExpression(node)) return;
    const name = node.name.text;
    if (LIGHT_DOM_ANYWHERE.has(name)) found = true;
    if (LIGHT_DOM_ON_THIS.has(name) && isThis(h, node.expression)) found = true;
  });
  return found;
}

function hasDecorator(h: Host, node: Node, name: string): boolean {
  return (h.decorators(node) ?? []).some((decorator) => {
    const expression = decorator.expression;
    const target = h.ts.isCallExpression(expression) ? expression.expression : expression;
    return nameOf(h, target) === name;
  });
}

export function needsAncestorStack(h: Host, cls: Node): boolean {
  if (hasDecorator(h, cls, "consume")) return true;
  if (cls.members.some((member: Node) => hasDecorator(h, member, "consume"))) return true;

  let found = false;
  for (const member of scannedMembers(h, cls)) {
    walk(h, member, (node) => {
      if (h.ts.isPropertyAccessExpression(node) && isThis(h, node.expression) && ANCESTOR_ON_THIS.has(node.name.text)) {
        found = true;
      }
    });
  }
  return found;
}

function cssText(h: Host, expression: Node): string | undefined {
  const t = h.ts;
  if (t.isTaggedTemplateExpression(expression)) {
    if (nameOf(h, expression.tag) !== "css") return undefined;
    return t.isNoSubstitutionTemplateLiteral(expression.template) ? expression.template.text : undefined;
  }
  if (t.isStringLiteral(expression) || t.isNoSubstitutionTemplateLiteral(expression)) return expression.text;
  if (t.isArrayLiteralExpression(expression)) {
    const parts = expression.elements.map((element: Node) => cssText(h, element));
    return parts.every((part: string | undefined): part is string => part !== undefined) ? parts.join("\n") : undefined;
  }
  return undefined;
}

export function extractStaticStyles(h: Host, cls: Node, framework: Framework): string | undefined {
  const t = h.ts;
  if (framework === "stencil") {
    const options = stencilComponentDecorator(h, cls)?.arguments[0];
    if (!options || !t.isObjectLiteralExpression(options)) return undefined;
    for (const property of options.properties) {
      if (t.isPropertyAssignment(property) && propertyName(h, property.name) === "styles") {
        return stringValues(h, property.initializer)?.join("").trim();
      }
    }
    return undefined;
  }

  for (const member of cls.members) {
    if (!t.isPropertyDeclaration(member) || propertyName(h, member.name) !== "styles") continue;
    const isStatic = member.modifiers?.some((modifier: Node) => modifier.kind === t.SyntaxKind.StaticKeyword);
    if (!isStatic || !member.initializer) continue;
    return cssText(h, member.initializer)?.trim();
  }
  return undefined;
}

/** `@ssr <mode>` on a class overrides the detected mode. Unknown values are ignored. */
export function manualDomComplexity(h: Host, cls: Node): DomComplexity | undefined {
  for (const tag of h.jsDocTags(cls)) {
    if (tag.tagName !== "ssr") continue;
    const [mode] = tag.text.trim().toLowerCase().split(/\s+/);
    if (DOM_COMPLEXITIES.has(mode as DomComplexity)) return mode as DomComplexity;
  }
  return undefined;
}

/** Elements a file defines without a class the class scan can see. See `frameworkElements`. */
export interface FrameworkElements {
  /** Tags from string-literal define calls, for the file's non-class elements. */
  tags: string[];
  /** `customElements.define` calls in the file whose tag is not a string literal, so the tag is unknown. */
  unresolved: number;
  /** The metadata every tag in `tags` gets. */
  metadata: SsrMetadata;
}

/**
 * Elements defined without a class, in a file that imports Preact, Solid, Svelte, or Vue. These
 * are `customElements.define(tag, value)`, Preact's `register(Component, tag)`, and solid-element's
 * `customElement(tag, ...)`. The class scan misses them, since they have no class declaration. A
 * define whose second argument names a class in the file is left to the class scan. Returns
 * `undefined` when the file defines none.
 */
export function frameworkElements(h: Host, sourceFile: Node): FrameworkElements | undefined {
  if (!importsFullDomFramework(h, sourceFile)) return undefined;
  const t = h.ts;
  const classNames = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (t.isClassDeclaration(statement) && statement.name) classNames.add(statement.name.text);
  }
  const tags = new Set<string>();
  let unresolved = 0;
  walk(h, sourceFile, (node) => {
    if (!t.isCallExpression(node)) return;
    const callee = node.expression;
    const [first, second] = node.arguments;
    const isDefine =
      t.isPropertyAccessExpression(callee) &&
      callee.name.text === "define" &&
      t.isIdentifier(callee.expression) &&
      callee.expression.text === "customElements";
    if (isDefine) {
      if (second && t.isIdentifier(second) && classNames.has(second.text)) return;
      if (t.isStringLiteral(first) || t.isNoSubstitutionTemplateLiteral(first)) tags.add(first.text);
      else unresolved++;
      return;
    }
    if (!t.isIdentifier(callee)) return;
    const literal = callee.text === "register" ? second : callee.text === "customElement" ? first : undefined;
    if (!literal || !(t.isStringLiteral(literal) || t.isNoSubstitutionTemplateLiteral(literal))) return;
    if (callee.text === "register" && first && t.isIdentifier(first) && classNames.has(first.text)) return;
    tags.add(literal.text);
  });
  if (tags.size === 0 && unresolved === 0) return undefined;
  return {
    tags: [...tags],
    unresolved,
    metadata: {
      framework: "vanilla",
      domComplexity: "full",
      dependencies: collectDependencies(h, sourceFile),
      needsLightDomChildren: false,
      needsAncestorStack: false,
    },
  };
}

export function analyzeClass(h: Host, cls: Node): SsrMetadata {
  const framework = detectFramework(h, cls);
  const staticStyles = extractStaticStyles(h, cls, framework);
  const ancestors = needsAncestorStack(h, cls);
  return {
    framework,
    domComplexity: manualDomComplexity(h, cls) ?? classifyComplexity(h, cls, framework, ancestors),
    dependencies: collectDependencies(h, cls),
    needsLightDomChildren: needsLightDomChildren(h, cls),
    needsAncestorStack: ancestors,
    ...(staticStyles !== undefined ? { staticStyles } : {}),
  };
}

/**
 * What a subclass inherits from its base: the base's rendering needs, merged with the subclass's
 * own. A base's `static styles`, client-only API use, or ancestor reads apply to every subclass.
 * The subclass's own styles win when it declares them.
 */
export function inheritMetadata(own: SsrMetadata, base: SsrMetadata): SsrMetadata {
  const needsAncestorStack = own.needsAncestorStack || base.needsAncestorStack;
  const merged: SsrMetadata = {
    ...own,
    domComplexity: mergeComplexity(own.domComplexity, base.domComplexity, needsAncestorStack),
    dependencies: [...new Set([...own.dependencies, ...base.dependencies])],
    needsLightDomChildren: own.needsLightDomChildren || base.needsLightDomChildren,
    needsAncestorStack,
  };
  const staticStyles = own.staticStyles ?? base.staticStyles;
  if (staticStyles !== undefined) merged.staticStyles = staticStyles;
  else delete merged.staticStyles;
  return merged;
}

function mergeComplexity(own: DomComplexity, base: DomComplexity, needsAncestorStack: boolean): DomComplexity {
  if (own === "client-only" || base === "client-only") return "client-only";
  if (own === "full" || base === "full" || needsAncestorStack) return "full";
  return "minimal";
}
