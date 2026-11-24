import { LitElement, css, html } from "lit";

class LitCounter extends LitElement {
  static properties = { start: { type: Number } };

  static styles = css`
    p {
      color: rebeccapurple;
    }
  `;

  constructor() {
    super();
    this.start = 0;
  }

  render() {
    return html`<p>count: ${this.start}</p>`;
  }
}
customElements.define("lit-counter", LitCounter);
