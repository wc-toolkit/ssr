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

class MyBadge extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<span class="badge">new</span>`;
  }
}
customElements.define("my-badge", MyBadge);

class MyApp extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<section><my-counter start="7"></my-counter></section>`;
  }
}
customElements.define("my-app", MyApp);

class MyRaw extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<my-counter start="1"></my-counter>`;
  }
}
customElements.define("my-raw", MyRaw);

class MyLoop extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<my-loop></my-loop>`;
  }
}
customElements.define("my-loop", MyLoop);

class MyEcho extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<p>${this.ssrContext.ancestors.join(" ")}</p>`;
  }
}
customElements.define("my-echo", MyEcho);

class MyPanel extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<div class="panel">${this.innerHTML}</div>`;
  }
}
customElements.define("my-panel", MyPanel);
