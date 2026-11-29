import { FASTElement, html, attr } from "@microsoft/fast-element";

const template = html`<p>count: ${(x) => x.start}</p>`;

export class FastCounter extends FASTElement {
  constructor() {
    super();
    this.start = 0;
  }
}
attr({ mode: "fromView", converter: { toView: (v) => v, fromView: (v) => Number(v) } })(FastCounter.prototype, "start");
// The generator reads this exact call form to find the tag, so it is not wrapped in void.
// oxlint-disable-next-line typescript/no-floating-promises
FastCounter.define({ name: "fast-counter", template });
