import "./console";
import "./polyfills";
import { createTreeWalker } from "./tree-walker";
import { patchTemplateMarkup } from "./template-markup";
import { installCustomElementLifecycle } from "./custom-elements";
import { parseHTML } from "linkedom";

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
// linkedom defines observedAttributes as a getter-only static on HTMLElement. Browsers
// do not, and component libraries (LWC) assign it on subclasses, which throws.
const baseElement = scope.HTMLElement as { observedAttributes?: unknown } | undefined;
if (baseElement && Object.getOwnPropertyDescriptor(baseElement, "observedAttributes")?.get) {
  Object.defineProperty(baseElement, "observedAttributes", { value: [], writable: true, configurable: true });
}
scope.CSSStyleSheet = ShimStyleSheet;
scope.window = globalThis;
(document as unknown as Record<string, unknown>).createTreeWalker = createTreeWalker;
patchTemplateMarkup(document);
installCustomElementLifecycle(scope.customElements as any, document);
scope.document = document;

const pending = new Map<number, any>();
let nextRenderId = 1;

// Two steps so the engine can drain deferred work (Lit, FAST and Stencil update
// in microtasks) before the shadow root is serialized.
function start(
  tagName: string,
  attributes: Record<string, string>,
  props: Record<string, unknown>,
  context: SsrContext,
  lightDom: string,
): number {
  if (!scope.customElements || !(scope.customElements as any).get(tagName)) {
    throw new Error(`<${tagName}> is not defined`);
  }
  const element: any = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  Object.assign(element, props);
  element.ssrContext = context;
  element.innerHTML = lightDom;
  document.body.appendChild(element);
  // FAST ignores attribute changes made before connection, so the callbacks run
  // after connectedCallback. Browsers run them first, and only for observed
  // attributes. linkedom reports no observedAttributes for Stencil components, so
  // every attribute is passed through. This is a known difference.
  if (typeof element.attributeChangedCallback === "function") {
    for (const [name, value] of Object.entries(attributes)) {
      element.attributeChangedCallback(name, null, value);
    }
  }
  const id = nextRenderId++;
  pending.set(id, element);
  return id;
}

function finish(id: number): string {
  const element = pending.get(id);
  if (!element) {
    throw new Error(`no pending render ${id}`);
  }
  pending.delete(id);
  try {
    const root = element.shadowRoot;
    if (!root) return "";
    const styles = (root.adoptedStyleSheets ?? []).map((sheet: ShimStyleSheet) => `<style>${sheet.cssText}</style>`).join("");
    return styles + root.innerHTML;
  } finally {
    element.remove();
  }
}

// Stencil emits events on prop changes. linkedom has no dispatchEvent or CustomEvent.
const elementPrototype = Object.getPrototypeOf(document.createElement("div"));
if (typeof elementPrototype.dispatchEvent !== "function") {
  elementPrototype.dispatchEvent = () => true;
}
if (scope.CustomEvent === undefined) {
  class CustomEvent {
    type: string;
    detail: unknown;
    bubbles: boolean;
    cancelable: boolean;
    composed: boolean;

    constructor(type: string, init: { detail?: unknown; bubbles?: boolean; cancelable?: boolean; composed?: boolean } = {}) {
      this.type = type;
      this.detail = init.detail ?? null;
      this.bubbles = init.bubbles ?? false;
      this.cancelable = init.cancelable ?? false;
      this.composed = init.composed ?? false;
    }
  }
  scope.CustomEvent = CustomEvent;
}

// FAST batches DOM updates with requestAnimationFrame. QuickJS has no frames or
// timers, so run the callback as a microtask, which the engine drains.
if (typeof scope.requestAnimationFrame !== "function") {
  scope.requestAnimationFrame = (callback: (time: number) => void): number => {
    Promise.resolve().then(() => callback(Date.now()));
    return 0;
  };
}

scope.__wcSsr = { start, finish };
