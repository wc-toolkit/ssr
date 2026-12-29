---
"@wc-toolkit/ssr": minor
---

Add `wcSsrVitePlugin` from `@wc-toolkit/ssr/vite`. In a Vite library-mode server build, it sets Lit's `isServer` flag to true, writes `ssr-components.wcssr` after the bundle, and runs the doctor on `ssr-manifest.json` when it exists. It needs one IIFE output chunk.
