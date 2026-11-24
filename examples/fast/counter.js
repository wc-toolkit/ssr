import { FASTElement, customElement, html, attr } from "@microsoft/fast-element";

const template = html`<p>count: ${(x) => x.start}</p>`;

class FastCounter extends FASTElement {
  start = 0;
}
attr({ mode: "fromView", converter: { toView: (v) => v, fromView: (v) => Number(v) } })(FastCounter.prototype, "start");
FastCounter.define({ name: "fast-counter", template });
