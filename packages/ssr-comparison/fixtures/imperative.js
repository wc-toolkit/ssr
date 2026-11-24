import { FASTElement, html } from "@microsoft/fast-element";

const template = html`<p>declared</p>`;

export class FastImperative extends FASTElement {
  connectedCallback() {
    super.connectedCallback();
    const note = document.createElement("span");
    note.textContent = "added imperatively";
    this.shadowRoot.appendChild(note);
  }
}
FastImperative.define({ name: "fast-imperative", template });
