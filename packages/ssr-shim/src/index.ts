import "./console";
import "./timers";
import "./observers";
import "./storage";
import "./raf";
type Attributes = Map<string, string>;

interface ElementConstructor {
  new (): ShimHTMLElement;
  observedAttributes?: string[];
}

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

class ShimShadowRoot {
  innerHTML = "";
  adoptedStyleSheets: ShimStyleSheet[] = [];
  readonly host: ShimHTMLElement;

  constructor(host: ShimHTMLElement) {
    this.host = host;
  }

  serialize(): string {
    const styles = this.adoptedStyleSheets.map((sheet) => `<style>${sheet.cssText}</style>`).join("");
    return styles + this.innerHTML;
  }
}

class ShimHTMLElement {
  private readonly attributes: Attributes = new Map();
  shadowRoot: ShimShadowRoot | null = null;
  ssrContext: SsrContext = { ancestors: [], elements: [], scope: [] };
  innerHTML = "";

  attachShadow(_init: { mode: "open" | "closed" }): ShimShadowRoot {
    this.shadowRoot = new ShimShadowRoot(this);
    return this.shadowRoot;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  setAttribute(name: string, value: string): void {
    const oldValue = this.getAttribute(name);
    this.attributes.set(name, String(value));
    this.notifyAttributeChanged(name, oldValue, String(value));
  }

  removeAttribute(name: string): void {
    const oldValue = this.getAttribute(name);
    if (!this.attributes.delete(name)) return;
    this.notifyAttributeChanged(name, oldValue, null);
  }

  addEventListener(): void {}

  removeEventListener(): void {}

  dispatchEvent(): boolean {
    return true;
  }

  private notifyAttributeChanged(name: string, oldValue: string | null, newValue: string | null): void {
    const ctor = this.constructor as ElementConstructor;
    const observed = ctor.observedAttributes ?? [];
    if (observed.includes(name) && typeof this.attributeChangedCallback === "function") {
      this.attributeChangedCallback(name, oldValue, newValue);
    }
  }

  attributeChangedCallback?(name: string, oldValue: string | null, newValue: string | null): void;
  connectedCallback?(): void;
}

const registry = new Map<string, ElementConstructor>();

const customElements = {
  define(name: string, ctor: ElementConstructor): void {
    if (registry.has(name)) {
      throw new Error(`Custom element "${name}" has already been defined`);
    }
    registry.set(name, ctor);
  },
  get(name: string): ElementConstructor | undefined {
    return registry.get(name);
  },
};

const pending = new Map<number, ShimHTMLElement>();
let nextRenderId = 1;

// Two steps so the engine can drain deferred work between them: `start` creates
// and connects the element, `finish` serializes its shadow root.
// The arguments arrive as JSON text: the renderer calls this function directly and
// does not build JS objects, so the parsing happens here.
function start(
  tagName: string,
  attributesJson: string,
  propsJson: string,
  contextJson: string,
  lightDom: string,
): number {
  const ctor = registry.get(tagName);
  if (!ctor) {
    throw new Error(`<${tagName}> is not defined`);
  }
  const attributes: Record<string, string> = JSON.parse(attributesJson);
  const props: Record<string, unknown> = JSON.parse(propsJson);
  const context: SsrContext = JSON.parse(contextJson);
  const element = new ctor();
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  Object.assign(element, props);
  element.ssrContext = context;
  element.innerHTML = lightDom;
  element.connectedCallback?.();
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
  return element.shadowRoot ? element.shadowRoot.serialize() : "";
}

const globals = globalThis as unknown as Record<string, unknown>;
globals.HTMLElement = ShimHTMLElement;
globals.CSSStyleSheet = ShimStyleSheet;
globals.customElements = customElements;
globals.__wcSsr = { start, finish, defined: () => [...registry.keys()] };

