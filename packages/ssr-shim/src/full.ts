import "./polyfills";
import { createTreeWalker } from "./tree-walker";
import { patchTemplateMarkup } from "./template-markup";
import { parseHTML } from "linkedom";

interface ElementConstructor {
  observedAttributes?: string[];
}

interface SsrContext {
  ancestors: string[];
}

class ShimStyleSheet {
  cssText = "";

  replaceSync(text: string): void {
    this.cssText = text;
  }

  replace(text: string): Promise<ShimStyleSheet> {
    this.replaceSync(text);
    return Promise.resolve(this);
  }
}

const { window, document } = parseHTML("<!doctype html><html><head></head><body></body></html>");

const scope = globalThis as unknown as Record<string, unknown>;
const windowGlobals = [
  "customElements",
  "HTMLElement",
  "Node",
  "NodeFilter",
  "Element",
  "DocumentFragment",
  "Text",
  "Comment",
  "Document",
  "ShadowRoot",
  "HTMLTemplateElement",
] as const;

const linkedomWindow = window as unknown as Record<string, unknown>;
for (const name of windowGlobals) {
  if (linkedomWindow[name] !== undefined) scope[name] = linkedomWindow[name];
}
scope.CSSStyleSheet = ShimStyleSheet;
scope.window = globalThis;
(document as unknown as Record<string, unknown>).createTreeWalker = createTreeWalker;
patchTemplateMarkup(document);
scope.document = document;

function setAttributeWithCallback(element: any, name: string, value: string): void {
  const observed = (element.constructor as ElementConstructor).observedAttributes ?? [];
  const oldValue = element.getAttribute(name);
  element.setAttribute(name, value);
  if (observed.includes(name) && typeof element.attributeChangedCallback === "function") {
    element.attributeChangedCallback(name, oldValue, value);
  }
}

async function render(
  tagName: string,
  attributes: Record<string, string>,
  props: Record<string, unknown>,
  context: SsrContext,
): Promise<string> {
  if (!scope.customElements || !(scope.customElements as any).get(tagName)) {
    throw new Error(`<${tagName}> is not defined`);
  }
  const element: any = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    setAttributeWithCallback(element, name, value);
  }
  Object.assign(element, props);
  element.ssrContext = context;
  document.body.appendChild(element);
  try {
    await element.updateComplete;
    const root = element.shadowRoot;
    if (!root) return "";
    const styles = (root.adoptedStyleSheets ?? []).map((sheet: ShimStyleSheet) => `<style>${sheet.cssText}</style>`).join("");
    return styles + root.innerHTML;
  } finally {
    element.remove();
  }
}

scope.__wcSsr = { render };
