---
"@wc-toolkit/ssr": minor
---

Remove `createRequestHandler`, `astroMiddleware`, `sveltekitHandle`, and `tanstackStartMiddleware` from `@wc-toolkit/ssr/middleware`. Each was a single call to `renderResponse`. Use `renderResponse(ssr, response)` in the framework's hook instead; the framework guide shows the one-line hook for Astro, SvelteKit, Next.js, and TanStack Start. `solidStartMiddleware`, `nitroRenderHook`, `eleventyTransform`, and `renderResponse` stay.
