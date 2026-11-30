class AcmeCounter extends HTMLElement {
  static observedAttributes = ["start"];

  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<p>count: ${this.getAttribute("start") ?? 0}</p>`;
  }
}
customElements.define("acme-counter", AcmeCounter);

class AcmeCard extends HTMLElement {
  items = [];

  connectedCallback() {
    this.attachShadow({ mode: "open" });
    const list = this.items.map((item) => `<li>${item}</li>`).join("");
    this.shadowRoot.innerHTML = `<ul class="card">${list}</ul>`;
  }
}
customElements.define("acme-card", AcmeCard);
