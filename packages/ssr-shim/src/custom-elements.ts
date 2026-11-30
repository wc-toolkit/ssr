// Browsers capture a custom element's lifecycle callbacks when define() runs and
// call those, not whatever the element's prototype has later. linkedom looks the
// callbacks up on the element at call time, so a library that swaps the prototype
// during construction (LWC does) loses them. This binds the captured callbacks to
// each element as own properties, which survive a prototype swap.

type AnyFunction = (...args: unknown[]) => unknown;

// Set while the renderer removes its own elements after a render. A server render never
// disconnects anything in a browser, so teardown must not run component disconnect code.
let engineTeardown = false;

/** Runs `fn` with disconnectedCallback suppressed (used for the renderer's own cleanup). */
export function withoutDisconnectCallbacks(fn: () => void): void {
  engineTeardown = true;
  try {
    fn();
  } finally {
    engineTeardown = false;
  }
}

const LIFECYCLE = ["connectedCallback", "disconnectedCallback", "attributeChangedCallback", "adoptedCallback"] as const;

type Callbacks = Partial<Record<(typeof LIFECYCLE)[number], AnyFunction>>;

interface Registry {
  define(name: string, constructor: AnyFunction, options?: unknown): void;
  get(name: string): AnyFunction | undefined;
  upgrade(element: any): void;
}

function reportObservedAttributes(element: any): void {
  const observed: string[] = element.constructor?.observedAttributes ?? [];
  if (typeof element.attributeChangedCallback !== "function") return;
  for (const name of observed) {
    const value = element.getAttribute?.(name);
    if (value !== null && value !== undefined) element.attributeChangedCallback(name, null, value);
  }
}

/** Installs the lifecycle capture. Returns the names passed to `define`, in order. */
export function installCustomElementLifecycle(registry: Registry, document: any): () => string[] {
  const captured = new WeakMap<AnyFunction, Callbacks>();
  const bound = new WeakSet<object>();
  const names: string[] = [];

  const bind = (element: any, constructor: AnyFunction | undefined): void => {
    if (!constructor || bound.has(element)) return;
    const callbacks = captured.get(constructor);
    if (!callbacks) return;
    bound.add(element);
    for (const name of LIFECYCLE) {
      const callback = callbacks[name];
      if (callback) {
        Object.defineProperty(element, name, {
          configurable: true,
          writable: true,
          value: (...args: unknown[]) => {
            if (name === "disconnectedCallback" && engineTeardown) return;
            return callback.apply(element, args);
          },
        });
      }
    }
  };

  const originalDefine = registry.define.bind(registry);
  registry.define = (name, constructor, options) => {
    originalDefine(name, constructor, options);
    names.push(name);
    // The spec reads observedAttributes once during define. Lit computes elementStyles in that
    // getter (finalize), so skipping it drops the subclass's styles.
    void (constructor as { observedAttributes?: unknown }).observedAttributes;
    const prototype = constructor.prototype;
    const callbacks: Callbacks = {};
    for (const callbackName of LIFECYCLE) {
      if (typeof prototype[callbackName] === "function") callbacks[callbackName] = prototype[callbackName];
    }
    captured.set(constructor, callbacks);
  };

  const originalCreateElement = document.createElement.bind(document);
  document.createElement = (tagName: string, options?: unknown): any => {
    const constructor = options === undefined ? registry.get(String(tagName).toLowerCase()) : undefined;
    // A browser constructs a custom element with no arguments. linkedom passes (ownerDocument, localName),
    // which a constructor parameter such as Angular's `injector` would receive as the document.
    const element = constructor
      ? new (constructor as new () => any)()
      : originalCreateElement(tagName, options);
    bind(element, registry.get(String(tagName).toLowerCase()));
    return element;
  };

  const originalUpgrade = registry.upgrade.bind(registry);
  registry.upgrade = (element: any): void => {
    originalUpgrade(element);
    bind(element, registry.get(element.getAttribute?.("is") || element.localName));
  };

  // A browser reports each observed attribute of an element it creates from a template clone,
  // and Lit creates its template contents this way. linkedom's cloneNode copies the attributes
  // without reporting them, so the property keeps its default (e.g. wa-button's appearance).
  const originalImportNode = document.importNode.bind(document);
  document.importNode = (node: any, deep?: boolean): any => {
    const imported = originalImportNode(node, deep);
    const elements = [imported, ...(imported.querySelectorAll?.("*") ?? [])];
    for (const element of elements) reportObservedAttributes(element);
    return imported;
  };

  return () => [...names];
}
