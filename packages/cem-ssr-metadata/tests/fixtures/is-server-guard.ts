import { isServer } from "lit";

export class ServerGuarded extends HTMLElement {
  connectedCallback() {
    if (isServer) return;
    localStorage.getItem("theme");
  }
}
customElements.define("server-guarded", ServerGuarded);

export class FeatureGuarded extends HTMLElement {
  connectedCallback() {
    this.theme = typeof localStorage !== "undefined" ? localStorage.getItem("theme") : null;
  }
}
customElements.define("feature-guarded", FeatureGuarded);

export class PositiveServerGuard extends HTMLElement {
  connectedCallback() {
    if (!isServer) {
      localStorage.getItem("theme");
    }
  }
}
customElements.define("positive-server-guard", PositiveServerGuard);
