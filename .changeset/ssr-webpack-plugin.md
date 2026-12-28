---
"@wc-toolkit/ssr": minor
---

Add `WcSsrWebpackPlugin` from `@wc-toolkit/ssr/webpack`. In a webpack server build with one chunk, it sets Lit's `isServer` flag to true, emits `<bundle name>.wcssr` next to the bundle, and reports the doctor's findings. It fails the build when the output isn't a single JavaScript file.

Also fix the doctor so it finds `customElements.define` calls whose tag is in backticks, which minifiers such as webpack's write.
