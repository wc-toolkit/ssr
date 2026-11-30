class AcmeCounter extends HTMLElement {
  static observedAttributes = ["start"];

  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = `<p>count: ${this.getAttribute("start") ?? 0}</p>`;
  }
}
customElements.define("acme-counter", AcmeCounter);

class AcmeCard extends HTMLElement {
  items = [];

  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const list = this.items.map((item) => `<li>${item}</li>`).join("");
    root.innerHTML = `<ul class="card">${list}</ul>`;
  }
}
customElements.define("acme-card", AcmeCard);
