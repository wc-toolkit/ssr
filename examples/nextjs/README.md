# @wc-toolkit/wc-ssr-nextjs-example

A Next.js (App Router) app that server-renders Web Components from a route handler. `app/route.ts` returns the page, and `createRequestHandler` from `@wc-toolkit/wc-ssr/middleware` rewrites its HTML.

Next.js middleware can't rewrite a page that Next renders itself, so the page is a route handler.

## Run it

From the repository root:

```sh
pnpm build:nextjs      # writes public/components.js and .next/
pnpm -C examples/nextjs start
```

Then open `http://localhost:3000/`. `tests/nextjs.test.mjs` starts the server and checks the page.
