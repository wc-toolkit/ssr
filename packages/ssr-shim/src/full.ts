import "./console";
import "./polyfills";
import "./observers";
import { createTreeWalker } from "./tree-walker";
import { patchTemplateMarkup } from "./template-markup";
import { installCustomElementLifecycle, withoutDisconnectCallbacks } from "./custom-elements";
import { parseHTML } from "linkedom";

interface AncestorElement {
  tag: string;
  attributes: Record<string, string>;
}

interface SsrContext {
  ancestors: string[];
  elements: AncestorElement[];
  scope: AncestorElement[];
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

// linkedom's base Node class returns null for these getters, and only its parent and child mixins
// implement them. Svelte reads Node.prototype's getters directly, so the base versions must work
// for every node, including document fragments.
const nodePrototype = window.Node.prototype;
Object.defineProperty(nodePrototype, "firstChild", {
  configurable: true,
  get(this: { childNodes: ArrayLike<unknown> }) {
    return this.childNodes[0] ?? null;
  },
});
Object.defineProperty(nodePrototype, "nextSibling", {
  configurable: true,
  get(this: { parentNode: { childNodes: ArrayLike<unknown> } | null }) {
    const parent = this.parentNode;
    if (!parent) return null;
    const siblings = Array.from(parent.childNodes);
    const index = siblings.indexOf(this);
    return index < 0 ? null : (siblings[index + 1] ?? null);
  },
});

const scope = globalThis as unknown as Record<string, unknown>;
const windowGlobals = [
  "EventTarget",
  "Event",
  "CustomEvent",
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
  "SVGElement",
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
const definedNames = installCustomElementLifecycle(scope.customElements as any, document);
// Libraries append document-level stylesheets at load. Document styles are not part of a
// shadow root, so the server render does not use them. Defined on the instance, not the
// prototype, so Lit's feature check still selects its <style> fallback for shadow roots.
if ((document as unknown as { adoptedStyleSheets?: unknown }).adoptedStyleSheets === undefined) {
  (document as unknown as { adoptedStyleSheets: unknown[] }).adoptedStyleSheets = [];
}
scope.document = document;

const pending = new Map<number, { element: any; top: any }>();
let nextRenderId = 1;

// Builds the component's DOM ancestors from its shadow scope, outermost first, and
// appends the component into them. Ancestors are plain elements, so an ancestor that is
// itself a registered component does not run its lifecycle here. Returns the outermost node.
function attachInChain(element: any, chain: AncestorElement[]): any {
  const ElementClass = scope.HTMLElement as unknown as new (owner: unknown, tag: string) => any;
  let parent: any = document.body;
  let top: any = undefined;
  for (const ancestor of chain) {
    const node = new ElementClass(document, ancestor.tag);
    for (const [name, value] of Object.entries(ancestor.attributes)) {
      node.setAttribute(name, value);
    }
    parent.appendChild(node);
    parent = node;
    top ??= node;
  }
  parent.appendChild(element);
  return top ?? element;
}

// Two steps so the engine can drain deferred work (Lit, FAST and Stencil update
// in microtasks) before the shadow root is serialized.
// The arguments arrive as JSON text: the renderer calls this function directly and
// does not build JS objects, so the parsing happens here.
function start(
  tagName: string,
  attributesJson: string,
  propsJson: string,
  contextJson: string,
  lightDom: string,
): number {
  if (!scope.customElements || !(scope.customElements as any).get(tagName)) {
    throw new Error(`<${tagName}> is not defined`);
  }
  const attributes: Record<string, string> = JSON.parse(attributesJson);
  const props: Record<string, unknown> = JSON.parse(propsJson);
  const context: SsrContext = JSON.parse(contextJson);
  const element: any = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  Object.assign(element, props);
  element.ssrContext = context;
  element.innerHTML = lightDom;
  const top = attachInChain(element, context.scope ?? []);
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
  pending.set(id, { element, top });
  return id;
}

function finish(id: number): string {
  const entry = pending.get(id);
  if (!entry) {
    throw new Error(`no pending render ${id}`);
  }
  pending.delete(id);
  const { element, top } = entry;
  try {
    const root = element.shadowRoot;
    if (!root) return "";
    const styles = (root.adoptedStyleSheets ?? [])
      .map((sheet: ShimStyleSheet) => `<style>${sheet.cssText}</style>`)
      .join("");
    return styles + root.innerHTML;
  } finally {
    withoutDisconnectCallbacks(() => top.remove());
  }
}

// Stencil emits events on prop changes. linkedom has no dispatchEvent or CustomEvent.
// Events are not delivered during a server render. linkedom's own dispatchEvent assigns to
// read-only Event fields (eventPhase), which throws when a component emits an event from
// firstUpdated, so the method is replaced on every element rather than only when missing.
const elementPrototype = Object.getPrototypeOf(document.createElement("div"));
elementPrototype.dispatchEvent = () => true;

// Form-associated components call attachInternals() in their constructor. linkedom has no
// ElementInternals. A server render has no form submission or validation, so the stub only
// has to accept the calls components make.
class ElementInternalsStub {
  readonly states = new Set<string>();
  readonly validity = { valid: true };
  readonly validationMessage = "";
  readonly willValidate = false;
  readonly labels: unknown[] = [];
  readonly form = null;
  setFormValue(): void {}
  setValidity(): void {}
  checkValidity(): boolean {
    return true;
  }
  reportValidity(): boolean {
    return true;
  }
}
if (typeof elementPrototype.attachInternals !== "function") {
  elementPrototype.attachInternals = function (): ElementInternalsStub {
    return new ElementInternalsStub();
  };
}
if (scope.CustomEvent === undefined) {
  class CustomEvent {
    type: string;
    detail: unknown;
    bubbles: boolean;
    cancelable: boolean;
    composed: boolean;

    constructor(
      type: string,
      init: { detail?: unknown; bubbles?: boolean; cancelable?: boolean; composed?: boolean } = {},
    ) {
      this.type = type;
      this.detail = init.detail ?? null;
      this.bubbles = init.bubbles ?? false;
      this.cancelable = init.cancelable ?? false;
      this.composed = init.composed ?? false;
    }
  }
  scope.CustomEvent = CustomEvent;
}

// Components read the locale at load (Web Awesome's LocalizeController). The values match the
// en-US locale that the browser pilot runs in, so server and client agree on localized output.
if (scope.navigator === undefined) {
  scope.navigator = { language: "en-US", languages: ["en-US"], userAgent: "ssr", platform: "" };
}

// Libraries create MutationObservers at load time (FAST 2 does). linkedom has none. A
// server render never mutates the DOM in a way an observer needs to see, so a no-op is enough.
if (typeof scope.MutationObserver !== "function") {
  scope.MutationObserver = class MutationObserver {
    observe(): void {}
    disconnect(): void {}
    takeRecords(): unknown[] {
      return [];
    }
  };
}

// FAST batches DOM updates with requestAnimationFrame. QuickJS has no frames or
// timers, so run the callback as a microtask, which the engine drains.
if (typeof scope.requestAnimationFrame !== "function") {
  scope.requestAnimationFrame = (callback: (time: number) => void): number => {
    void Promise.resolve().then(() => callback(Date.now()));
    return 0;
  };
}

scope.__wcSsr = { start, finish, defined: definedNames };
