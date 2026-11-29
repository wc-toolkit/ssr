import { LitElement, css, html } from "lit";

class LitStyled extends LitElement {
  static styles = [
    css`
      p {
        color: red;
      }
    `,
    css`
      span {
        font-weight: bold;
      }
    `,
  ];

  render() {
    return html`<p>one</p>
      <span>two</span>`;
  }
}
customElements.define("lit-styled", LitStyled);
