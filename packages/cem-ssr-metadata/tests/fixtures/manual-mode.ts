/** @ssr client-only */
export class ManualClientOnly extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
  }
}
customElements.define("manual-client-only", ManualClientOnly);

/** @ssr full */
export class ManualFull extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
  }
}
customElements.define("manual-full", ManualFull);

declare class LitElement extends HTMLElement {}

/** @ssr minimal */
export class ManualMinimal extends LitElement {}
customElements.define("manual-minimal", ManualMinimal);
