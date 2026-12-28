---
"@wc-toolkit/cem-ssr-metadata": minor
"@wc-toolkit/ssr": patch
---

Treat `ResizeObserver`, `IntersectionObserver`, `localStorage`, `sessionStorage`, and `requestAnimationFrame` usage as server-renderable: provide no-op observer stubs, empty in-memory storages, and microtask-based `requestAnimationFrame` in both DOM tiers, and stop classifying unguarded usage of those APIs as `client-only`.
