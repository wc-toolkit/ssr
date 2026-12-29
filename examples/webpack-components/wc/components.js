// Written as a Lit component would be: a guard reads the isServer flag, which the server build sets to true.
import { isServer } from "lit-html/is-server.js";

class WebpackCounter extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const label = isServer ? "rendered on the server" : "rendered in the browser";
    root.innerHTML = `<p>Count: ${this.getAttribute("start") ?? 0} (${label})</p>`;
  }
}

customElements.define("webpack-counter", WebpackCounter);
