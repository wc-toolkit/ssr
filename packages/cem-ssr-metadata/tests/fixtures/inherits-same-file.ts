class AncestorBase extends HTMLElement {
  connectedCallback() {
    this.closest("section");
  }
}

export class AncestorChild extends AncestorBase {}
customElements.define("ancestor-child", AncestorChild);
