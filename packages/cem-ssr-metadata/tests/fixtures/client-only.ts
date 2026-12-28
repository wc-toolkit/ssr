export class MyChart extends HTMLElement {
  connectedCallback() {
    document.createElement("canvas").getContext("2d");
  }
}
customElements.define("my-chart", MyChart);
