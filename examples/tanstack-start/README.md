# @wc-toolkit/wc-ssr-tanstack-start-example

A TanStack Start app (Nitro deployment) that server-renders Web Components. `src/start.ts` adds `tanstackStartMiddleware` from `@wc-toolkit/wc-ssr/middleware` as a global request middleware, so every server-rendered page gets Declarative Shadow DOM.

`src/routes/__root.tsx` loads the browser bundle, and `lib/ssr.ts` reads the wasm and the bundle from the project directory.

## Run it

From the repository root:

```sh
pnpm build:tanstack-start   # writes public/components.js and .output/
pnpm -C examples/tanstack-start start
```

Then open `http://localhost:3000/`. `tests/tanstack-start.test.mjs` starts the server and checks the page.
