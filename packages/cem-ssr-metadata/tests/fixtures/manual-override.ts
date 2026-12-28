import { ManualBase } from "./manual-base";

/** @ssr full */
export class ManualOverride extends ManualBase {
  connectedCallback() {
    this.attachShadow({ mode: "open" });
  }
}
customElements.define("manual-override", ManualOverride);
