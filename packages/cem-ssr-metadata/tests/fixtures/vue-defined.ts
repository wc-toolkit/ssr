import { defineCustomElement, h } from "vue";

const card = html`<my-child></my-child>`;

const Counter = defineCustomElement({
  render() {
    return h("p", card);
  },
});

customElements.define("vue-counter", Counter);
