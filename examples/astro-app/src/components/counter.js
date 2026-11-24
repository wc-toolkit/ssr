class AstroCounter extends HTMLElement {
  static observedAttributes = ["start"];

  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<p>count: ${this.getAttribute("start") ?? 0}</p>`;
  }
}
customElements.define("astro-counter", AstroCounter);
