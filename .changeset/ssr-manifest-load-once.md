---
"@wc-toolkit/ssr": patch
---

The manifest is parsed once, in `createSsr`, instead of on every render. A manifest that doesn't parse now makes `createSsr` throw `SsrError`, where it previously threw on the first render.
