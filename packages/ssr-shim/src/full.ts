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

function observedAttributeNames(element: any): string[] {
  return (element.constructor as ElementConstructor).observedAttributes ?? [];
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
    element.setAttribute(name, value);
  }
  Object.assign(element, props);
  element.ssrContext = context;
  document.body.appendChild(element);
  // FAST ignores attribute changes made before connection, so the callbacks run
  // after connectedCallback. Browsers run them first; this is a known difference.
  const observed = observedAttributeNames(element);
  for (const [name, value] of Object.entries(attributes)) {
    if (observed.includes(name) && typeof element.attributeChangedCallback === "function") {
      element.attributeChangedCallback(name, null, value);
    }
  }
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

// FAST batches DOM updates with requestAnimationFrame. QuickJS has no frames or
// timers, so run the callback as a microtask, which the engine drains.
if (typeof scope.requestAnimationFrame !== "function") {
  scope.requestAnimationFrame = (callback: (time: number) => void): number => {
    Promise.resolve().then(() => callback(Date.now()));
    return 0;
  };
}

scope.__wcSsr = { render };
