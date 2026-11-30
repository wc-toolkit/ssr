# @wc-toolkit/wc-ssr-react-router-example

A React Router v8 framework-mode app that server-renders Web Components. `app/entry.server.tsx` wraps the default document renderer with `renderResponse` from `@wc-toolkit/wc-ssr/middleware`.

`renderResponse` reads the whole stream before it rewrites the HTML, so this route is buffered rather than streamed.

## Run it

From the repository root:

```sh
pnpm build:react-router   # writes public/components.js and build/
pnpm -C examples/react-router start
```

Then open `http://localhost:3000/`. `tests/react-router.test.mjs` starts the server and checks the page.
