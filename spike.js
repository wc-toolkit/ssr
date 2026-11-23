(function () {
  const registry = new Map();
  class HTMLElement {
    constructor() { this.shadowRoot = null; this.attributes = {}; }
    attachShadow() { this.shadowRoot = { html: "" }; return this.shadowRoot; }
  }
  globalThis.HTMLElement = HTMLElement;
  globalThis.customElements = { define(name, ctor) { registry.set(name, ctor); } };

  class MyCounter extends HTMLElement {
    connectedCallback() {
      this.attachShadow();
      this.shadowRoot.html = `<p>count: ${this.attributes.start ?? 0}</p>`;
    }
  }
  customElements.define("my-counter", MyCounter);

  const el = new (registry.get("my-counter"))();
  el.attributes.start = "3";
  el.connectedCallback();
  return `<my-counter><template shadowrootmode="open">${el.shadowRoot.html}</template></my-counter>`;
})()
