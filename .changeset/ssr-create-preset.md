---
"@wc-toolkit/ssr": minor
---

Adds `createPreset`, which pre-wires a component library's components and manifest for users. It returns `renderPage`, `getSsr`, `head`, and `middleware.response`. Renderers are cached per `wasm` module, and a renderer that fails to create is not cached. On Node, the bundled wasm loads when `wasm` is omitted.
