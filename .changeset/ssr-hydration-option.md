---
"@wc-toolkit/ssr": minor
---

Add `hydrationScript` and the `hydration` option on `createPreset`. `auto` (the default) returns the replace script when the manifest lists a Lit or Stencil element, and nothing otherwise. `keep` and `replace` set it explicitly. `head()` follows the same choice.
