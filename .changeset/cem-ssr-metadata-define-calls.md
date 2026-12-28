---
"@wc-toolkit/cem-ssr-metadata": minor
---

Write SSR entries for elements defined without a class, in files that import Preact, Solid, Svelte, or Vue: `customElements.define("tag", value)`, Preact's `register(Component, "tag")`, and solid-element's `customElement("tag", ...)`. Each gets `domComplexity: "full"` and its dependencies from the file. A define with a tag that isn't a string literal gets no entry, and the plugin warns with the file name. Both entries (analyzer and cem-generator) behave the same.
