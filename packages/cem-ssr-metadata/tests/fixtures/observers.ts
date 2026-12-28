export class ObserverCard extends HTMLElement {
  connectedCallback() {
    new ResizeObserver(() => {});
    new IntersectionObserver(() => {});
  }
}
customElements.define("observer-card", ObserverCard);
