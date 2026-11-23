class MyCounter extends HTMLElement {
  static observedAttributes = ["start"];

  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<p>count: ${this.getAttribute("start") ?? 0}</p>`;
  }
}
customElements.define("my-counter", MyCounter);

const cardStyles = new CSSStyleSheet();
cardStyles.replaceSync(".card { border: 1px solid #ccc; }");

class MyCard extends HTMLElement {
  items = [];

  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.adoptedStyleSheets = [cardStyles];
    const list = this.items.map((item) => `<li>${item}</li>`).join("");
    this.shadowRoot.innerHTML = `<ul class="card">${list}</ul>`;
  }
}
customElements.define("my-card", MyCard);
