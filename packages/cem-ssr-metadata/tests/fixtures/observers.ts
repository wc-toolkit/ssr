export class ObserverCard extends HTMLElement {
  connectedCallback() {
    new ResizeObserver(() => {});
    new IntersectionObserver(() => {});
    localStorage.getItem("theme");
    sessionStorage.getItem("theme");
    requestAnimationFrame(() => {});
  }
}
customElements.define("observer-card", ObserverCard);
