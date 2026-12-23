---
"@wc-toolkit/ssr": patch
---

The full tier no longer parses `<style>` sheets. `style.sheet` is an empty sheet on the server, so `cssRules` is empty. This cuts the renderer by about 120 KB gzipped.
