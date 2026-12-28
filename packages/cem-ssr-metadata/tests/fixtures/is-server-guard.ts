import { isServer } from "lit";

export class ServerGuarded extends HTMLElement {
  connectedCallback() {
    if (isServer) return;
    document.createElement("canvas").getContext("2d");
  }
}
customElements.define("server-guarded", ServerGuarded);

export class FeatureGuarded extends HTMLElement {
  connectedCallback() {
    this.context = typeof getContext !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  }
}
customElements.define("feature-guarded", FeatureGuarded);

export class PositiveServerGuard extends HTMLElement {
  connectedCallback() {
    if (!isServer) {
      document.createElement("canvas").getContext("2d");
    }
  }
}
customElements.define("positive-server-guard", PositiveServerGuard);
