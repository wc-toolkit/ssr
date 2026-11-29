type AnyNode = any;

function findDescriptor(target: AnyNode, name: string): PropertyDescriptor | undefined {
  let proto = Object.getPrototypeOf(target);
  while (proto) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, name);
    if (descriptor) return descriptor;
    proto = Object.getPrototypeOf(proto);
  }
  return undefined;
}

// The HTML spec parses `<?...>` as a bogus comment, but linkedom keeps it as text.
// Lit marks child bindings this way, so rewrite it to the equivalent comment.
export function rewriteProcessingInstructions(markup: string): string {
  return markup.replace(/<\?([^>]*)>/g, "<!--?$1-->");
}

export function patchTemplateMarkup(document: AnyNode): void {
  if (typeof document.adoptNode !== "function") {
    document.adoptNode = (node: AnyNode): AnyNode => node;
  }
  const originalCreateElement = document.createElement.bind(document);
  document.createElement = (tagName: string, options?: unknown): AnyNode => {
    const element = originalCreateElement(tagName, options);
    if (String(tagName).toLowerCase() !== "template") return element;
    const descriptor = findDescriptor(element, "innerHTML");
    if (!descriptor?.set) return element;
    Object.defineProperty(element, "innerHTML", {
      configurable: true,
      get: () => descriptor.get?.call(element),
      set: (markup: string) => {
        descriptor.set?.call(element, rewriteProcessingInstructions(String(markup)));
      },
    });
    return element;
  };
}
