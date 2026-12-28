export class ClientBase extends HTMLElement {
  connectedCallback() {
    localStorage.getItem("theme");
  }
}
