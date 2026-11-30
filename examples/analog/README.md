# @wc-toolkit/wc-ssr-analog-example

An Analog (Angular) app that uses a custom server entry, `src/server/main.ts`. The entry is a Fetchable module: it serves the component bundle, lets Analog render the Angular page, and passes the HTML through `renderResponse` from `@wc-toolkit/wc-ssr/middleware`.

Analog's default server runs on Nitro, which doesn't expose a hook for rewriting response bodies. The custom entry is the route to wc-ssr here.

`src/app/pages/index.page.ts` sets `CUSTOM_ELEMENTS_SCHEMA`, so Angular accepts the `acme-counter` tag.

## Run it

From the repository root:

```sh
pnpm build:analog          # writes public/components.js and dist/
pnpm -C examples/analog start
```

Then open `http://localhost:3000/`. `tests/analog.test.mjs` starts the server and checks the page.

`serve.mjs` runs the built entry with `srvx` and serves `dist/client` itself, because Analog's custom server doesn't serve client files or listen on a port. Prerendering is not available with a custom server.
