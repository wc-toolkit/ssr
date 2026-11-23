import { LitElement, html } from "lit";

class LitCounter extends LitElement {
  static properties = { start: { type: Number } };

  constructor() {
    super();
    this.start = 0;
  }

  render() {
    return html`<p>count: ${this.start}</p>`;
  }
}
customElements.define("lit-counter", LitCounter);
