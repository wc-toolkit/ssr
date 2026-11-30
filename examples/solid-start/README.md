# @wc-toolkit/wc-ssr-solid-start-example

A SolidStart v2 app that server-renders Web Components. `src/middleware/index.ts` adds `solidStartMiddleware` from `@wc-toolkit/wc-ssr/middleware` to the request pipeline, so every server-rendered page gets Declarative Shadow DOM.

`vite.config.ts` registers the middleware with `solidStart({ middleware })`. `src/entry-server.tsx` loads the browser bundle.

## Run it

From the repository root:

```sh
pnpm build:solid-start   # writes public/components.js and .output/
pnpm -C examples/solid-start start
```

Then open `http://localhost:3000/`. `tests/solid-start.test.mjs` starts the server and checks the page.
