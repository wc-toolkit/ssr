import { defineCustomElement, h } from "vue";

const Counter = defineCustomElement({
  props: { start: { type: [Number, String], default: 0 } },
  render() {
    return h("p", `count: ${this.start}`);
  },
});

customElements.define("vue-counter", Counter);
