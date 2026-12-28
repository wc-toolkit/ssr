export class ClientBase extends HTMLElement {
  connectedCallback() {
    document.createElement("canvas").getContext("2d");
  }
}
