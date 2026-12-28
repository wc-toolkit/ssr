---
"@wc-toolkit/ssr": minor
---

Add `wc-ssr doctor`, which checks the manifest against the server bundle and an optional page, and reports what it finds. `wc-ssr build` now uses `ssr-manifest.json` in the working directory: it turns on the Lit `isServer` alias when the manifest lists a Lit element, and runs the doctor afterward.

Add `hydrationScript` and the `hydration` option on `createPreset`. `auto` (the default) returns the replace script when the manifest lists a Lit or Stencil element, and nothing otherwise. `keep` and `replace` set it explicitly. `head()` follows the same choice.
