# @wc-toolkit/wc-ssr-remix-example

A React Router v8 framework-mode app that server-renders Web Components. `app/entry.server.tsx` wraps the default document renderer with `renderResponse` from `@wc-toolkit/wc-ssr/middleware`.

`renderResponse` reads the whole stream before it rewrites the HTML, so this route is buffered rather than streamed.

## Run it

From the repository root:

```sh
pnpm build:remix       # writes public/components.js and build/
pnpm -C examples/remix start
```

Then open `http://localhost:3000/`. `tests/remix.test.mjs` starts the server and checks the page.
