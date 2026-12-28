---
"@wc-toolkit/cem-ssr-metadata": minor
"@wc-toolkit/ssr": patch
---

Treat `ResizeObserver` and `IntersectionObserver` usage as server-renderable: provide no-op stubs in both DOM tiers and stop classifying unguarded observer usage as `client-only`.
