import type * as TS from "typescript";
import type { AnalyzePhaseParams } from "@custom-elements-manifest/analyzer";
import type { DomComplexity, Framework, SsrMetadata } from "./types.js";

export type TypeScript = AnalyzePhaseParams["ts"];

const LIFECYCLE_METHODS = new Set(["connectedCallback", "willUpdate", "render"]);

const CLIENT_ONLY_APIS = new Set([
  "getContext",
  "IntersectionObserver",
  "ResizeObserver",
  "localStorage",
  "sessionStorage",
  "requestAnimationFrame",
]);

const FULL_DOM_APIS = new Set([
  "createElement",
  "querySelector",
  "querySelectorAll",
  "appendChild",
  "insertBefore",
  "closest",
]);

const LIGHT_DOM_ON_THIS = new Set(["children", "childNodes", "querySelector"]);
const LIGHT_DOM_ANYWHERE = new Set(["assignedElements", "assignedNodes"]);
const ANCESTOR_ON_THIS = new Set(["closest", "parentElement", "parentNode"]);

const CUSTOM_ELEMENT_TAG = /<([a-z][a-z0-9]*-[a-z0-9-]*)/g;
const CUSTOM_ELEMENT_NAME = /^[a-z][a-z0-9]*-[a-z0-9-]*$/;
const WINDOW_DEFINED = /typeof\s+window\s*(!==|!=)\s*["']undefined["']/;
const WINDOW_UNDEFINED = /typeof\s+window\s*(===|==)\s*["']undefined["']/;

/** Methods whose bodies are inspected for DOM complexity and light DOM / ancestor use. */
function scannedMembers(ts: TypeScript, cls: TS.ClassDeclaration): TS.Node[] {
  return cls.members.filter((member) => {
    if (ts.isConstructorDeclaration(member)) return true;
    return ts.isMethodDeclaration(member) && LIFECYCLE_METHODS.has(propertyName(ts, member.name) ?? "");
  });
}

function propertyName(ts: TypeScript, name: TS.PropertyName | undefined): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }
  return undefined;
}

/** The rightmost name of an identifier or property access (`a.b.c` -> `c`). */
function nameOf(ts: TypeScript, expression: TS.Expression): string | undefined {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return undefined;
}

function walk(ts: TypeScript, root: TS.Node, visit: (node: TS.Node) => void): void {
  visit(root);
  ts.forEachChild(root, (child) => walk(ts, child, visit));
}

export function detectFramework(ts: TypeScript, cls: TS.ClassDeclaration): Framework {
  for (const clause of cls.heritageClauses ?? []) {
    if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
    for (const heritage of clause.types) {
      const name = nameOf(ts, heritage.expression);
      if (name === "LitElement") return "lit";
      if (name === "FASTElement") return "fast";
    }
  }
  if (hasStencilComponentDecorator(ts, cls)) return "stencil";
  return "vanilla";
}

function stencilComponentNames(ts: TypeScript, sourceFile: TS.SourceFile): Set<string> {
  const names = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    if (!ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== "@stencil/core") continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      if ((element.propertyName ?? element.name).text === "Component") names.add(element.name.text);
    }
  }
  return names;
}

/** The tag from a Stencil `@Component({ tag: "..." })` decorator, if present. */
export function stencilComponentTag(ts: TypeScript, cls: TS.ClassDeclaration): string | undefined {
  const options = stencilComponentDecorator(ts, cls)?.arguments[0];
  if (!options || !ts.isObjectLiteralExpression(options)) return undefined;
  for (const property of options.properties) {
    if (ts.isPropertyAssignment(property) && propertyName(ts, property.name) === "tag") {
      return stringValues(ts, property.initializer)?.join("");
    }
  }
  return undefined;
}

function stencilComponentDecorator(ts: TypeScript, cls: TS.ClassDeclaration): TS.CallExpression | undefined {
  const sourceFile = cls.getSourceFile();
  const names = stencilComponentNames(ts, sourceFile);
  for (const decorator of ts.getDecorators(cls) ?? []) {
    const expression = decorator.expression;
    if (ts.isCallExpression(expression) && ts.isIdentifier(expression.expression) && names.has(expression.expression.text)) {
      return expression;
    }
  }
  return undefined;
}

function hasStencilComponentDecorator(ts: TypeScript, cls: TS.ClassDeclaration): boolean {
  return stencilComponentDecorator(ts, cls) !== undefined;
}

function endsWithReturn(ts: TypeScript, statement: TS.Statement): boolean {
  if (ts.isReturnStatement(statement)) return true;
  if (ts.isBlock(statement)) {
    const last = statement.statements[statement.statements.length - 1];
    return last !== undefined && ts.isReturnStatement(last);
  }
  return false;
}

/**
 * A browser API use is guarded when an enclosing `if`, ternary, or `&&` tests
 * `typeof window !== 'undefined'`, or when an earlier statement in the same block
 * returns early on `typeof window === 'undefined'` or on Lit's `isServer` flag.
 */
function isGuarded(ts: TypeScript, node: TS.Node, boundary: TS.Node, api: string): boolean {
  let child: TS.Node = node;
  let parent: TS.Node | undefined = node.parent;
  while (parent && child !== boundary) {
    if (ts.isIfStatement(parent) && child === parent.thenStatement && isFeatureGuard(parent.expression.getText(), api)) {
      return true;
    }
    if (ts.isConditionalExpression(parent) && child === parent.whenTrue && isFeatureGuard(parent.condition.getText(), api)) {
      return true;
    }
    if (
      ts.isBinaryExpression(parent) &&
      parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
      child === parent.right &&
      isFeatureGuard(parent.left.getText(), api)
    ) {
      return true;
    }
    if ((ts.isBlock(parent) || ts.isSourceFile(parent)) && earlyReturnBefore(ts, parent, child)) {
      return true;
    }
    child = parent;
    parent = parent.parent;
  }
  return false;
}

/**
 * A positive guard: `typeof window !== 'undefined'`, a feature test for the API itself
 * (`typeof ResizeObserver !== 'undefined'`), or the Lit `!isServer` check.
 */
function isFeatureGuard(text: string, api: string): boolean {
  const apiTest = new RegExp(`typeof\\s+${api}\\s*(!==|!=)\\s*["']undefined["']`);
  return WINDOW_DEFINED.test(text) || apiTest.test(text) || text.trim() === "!isServer";
}

/** `typeof window === 'undefined'`, or Lit's `isServer` flag, which is true only in a server build. */
function isServerGuard(text: string): boolean {
  return WINDOW_UNDEFINED.test(text) || text.trim() === "isServer";
}

function earlyReturnBefore(ts: TypeScript, container: TS.Block | TS.SourceFile, child: TS.Node): boolean {
  const index = container.statements.indexOf(child as TS.Statement);
  for (let i = 0; i < index; i++) {
    const statement = container.statements[i];
    if (
      ts.isIfStatement(statement) &&
      isServerGuard(statement.expression.getText()) &&
      endsWithReturn(ts, statement.thenStatement)
    ) {
      return true;
    }
  }
  return false;
}

export function classifyComplexity(
  ts: TypeScript,
  cls: TS.ClassDeclaration,
  framework: Framework,
  needsAncestors: boolean,
): DomComplexity {
  let clientOnly = false;
  let fullDom = false;

  for (const member of scannedMembers(ts, cls)) {
    walk(ts, member, (node) => {
      // The operand of `typeof` is a feature test, not a use of the API.
      if (ts.isTypeOfExpression(node.parent)) return;
      if (ts.isIdentifier(node) && CLIENT_ONLY_APIS.has(node.text) && !isGuarded(ts, node, member, node.text)) {
        clientOnly = true;
      }
      if (ts.isPropertyAccessExpression(node) && FULL_DOM_APIS.has(node.name.text)) {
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

function templateText(ts: TypeScript, template: TS.TemplateLiteral): string[] {
  if (ts.isNoSubstitutionTemplateLiteral(template)) return [template.text];
  return [template.head.text, ...template.templateSpans.map((span) => span.literal.text)];
}

function stringValues(ts: TypeScript, expression: TS.Expression): string[] | undefined {
  if (ts.isStringLiteral(expression)) return [expression.text];
  if (ts.isNoSubstitutionTemplateLiteral(expression)) return [expression.text];
  if (ts.isTemplateExpression(expression)) return templateText(ts, expression);
  return undefined;
}

export function collectDependencies(ts: TypeScript, cls: TS.ClassDeclaration): string[] {
  const tags = new Set<string>();
  const addMarkup = (texts: string[]) => {
    for (const text of texts) {
      for (const match of text.matchAll(CUSTOM_ELEMENT_TAG)) tags.add(match[1]);
    }
  };

  walk(ts, cls, (node) => {
    if (ts.isTaggedTemplateExpression(node) && nameOf(ts, node.tag) === "html") {
      addMarkup(templateText(ts, node.template));
    }
    if (ts.isCallExpression(node) && nameOf(ts, node.expression) === "createElement") {
      const [first] = node.arguments;
      const values = first ? stringValues(ts, first) : undefined;
      for (const value of values ?? []) {
        if (CUSTOM_ELEMENT_NAME.test(value)) tags.add(value);
      }
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.name.text === "innerHTML"
    ) {
      const values = stringValues(ts, node.right);
      if (values) addMarkup(values);
    }
  });

  return [...tags].sort();
}

// Standard DOM reads of the host's children. Scans the whole class, since reads often sit in
// template helpers or class fields. Library helpers that wrap these reads are not recognized
// here; declared slots (see plugin.ts) cover those.
export function needsLightDomChildren(ts: TypeScript, cls: TS.ClassDeclaration): boolean {
  let found = false;
  walk(ts, cls, (node) => {
    if (!ts.isPropertyAccessExpression(node)) return;
    const name = node.name.text;
    if (LIGHT_DOM_ANYWHERE.has(name)) found = true;
    if (LIGHT_DOM_ON_THIS.has(name) && node.expression.kind === ts.SyntaxKind.ThisKeyword) found = true;
  });
  return found;
}

export function needsAncestorStack(ts: TypeScript, cls: TS.ClassDeclaration): boolean {
  if (cls.members.some((member) => hasDecorator(ts, member, "consume"))) return true;
  if (hasDecorator(ts, cls, "consume")) return true;

  let found = false;
  for (const member of scannedMembers(ts, cls)) {
    walk(ts, member, (node) => {
      if (
        ts.isPropertyAccessExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ThisKeyword &&
        ANCESTOR_ON_THIS.has(node.name.text)
      ) {
        found = true;
      }
    });
  }
  return found;
}

function hasDecorator(ts: TypeScript, node: TS.Node, name: string): boolean {
  return (ts.getDecorators(node as TS.HasDecorators) ?? []).some((decorator) => {
    const expression = decorator.expression;
    const target = ts.isCallExpression(expression) ? expression.expression : expression;
    return nameOf(ts, target as TS.Expression) === name;
  });
}

function cssText(ts: TypeScript, expression: TS.Expression): string | undefined {
  if (ts.isTaggedTemplateExpression(expression)) {
    if (nameOf(ts, expression.tag) !== "css") return undefined;
    return ts.isNoSubstitutionTemplateLiteral(expression.template) ? expression.template.text : undefined;
  }
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) return expression.text;
  if (ts.isArrayLiteralExpression(expression)) {
    const parts = expression.elements.map((element) => cssText(ts, element));
    return parts.every((part): part is string => part !== undefined) ? parts.join("\n") : undefined;
  }
  return undefined;
}

export function extractStaticStyles(ts: TypeScript, cls: TS.ClassDeclaration, framework: Framework): string | undefined {
  if (framework === "stencil") {
    const decorator = stencilComponentDecorator(ts, cls);
    const options = decorator?.arguments[0];
    if (!options || !ts.isObjectLiteralExpression(options)) return undefined;
    for (const property of options.properties) {
      if (ts.isPropertyAssignment(property) && propertyName(ts, property.name) === "styles") {
        return stringValues(ts, property.initializer)?.join("").trim();
      }
    }
    return undefined;
  }

  for (const member of cls.members) {
    if (!ts.isPropertyDeclaration(member) || propertyName(ts, member.name) !== "styles") continue;
    const isStatic = member.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword);
    if (!isStatic || !member.initializer) continue;
    return cssText(ts, member.initializer)?.trim();
  }
  return undefined;
}

export function analyzeClass(ts: TypeScript, cls: TS.ClassDeclaration): SsrMetadata {
  const framework = detectFramework(ts, cls);
  const staticStyles = extractStaticStyles(ts, cls, framework);
  const ancestors = needsAncestorStack(ts, cls);
  return {
    framework,
    domComplexity: classifyComplexity(ts, cls, framework, ancestors),
    dependencies: collectDependencies(ts, cls),
    needsLightDomChildren: needsLightDomChildren(ts, cls),
    needsAncestorStack: ancestors,
    ...(staticStyles !== undefined ? { staticStyles } : {}),
  };
}
