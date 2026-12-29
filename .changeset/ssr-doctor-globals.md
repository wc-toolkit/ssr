---
"@wc-toolkit/ssr": minor
---

The doctor reads the server bundle for browser globals it uses, such as `matchMedia` or `IntersectionObserver`, and warns about each one the tier doesn't provide. The globals list comes from TypeScript's DOM library, and what each tier provides is measured by rendering a probe component.
