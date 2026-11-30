# @wc-toolkit/wc-ssr-nuxt-example

A Nuxt app that server-renders Web Components. `server/plugins/wc-ssr.ts` adds `nitroRenderHook` from `@wc-toolkit/wc-ssr/middleware` to Nitro's `render:response` hook, so every server-rendered page gets Declarative Shadow DOM.

`nuxt.config.ts` loads the bundle in the browser and tells Vue that `acme-*` tags are custom elements.

## Run it

From the repository root:

```sh
pnpm build:nuxt        # writes public/components.js and .output/
pnpm -C examples/nuxt start
```

Then open `http://localhost:3000/`. `tests/nuxt.test.mjs` starts the server and checks the page.
