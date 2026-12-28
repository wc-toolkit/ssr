export class MyChart extends HTMLElement {
  connectedCallback() {
    localStorage.getItem("theme");
  }
}
customElements.define("my-chart", MyChart);
