export class ClientBase extends HTMLElement {
  connectedCallback() {
    new ResizeObserver(() => {});
  }
}
