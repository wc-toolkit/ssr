# @wc-toolkit/wc-ssr-sveltekit-example

A SvelteKit app that server-renders Web Components. `src/hooks.server.ts` adds `sveltekitHandle` from `@wc-toolkit/wc-ssr/middleware` as the `handle` hook, so every server-rendered page gets Declarative Shadow DOM.

The component bundle is built into `static/components.js`, which SvelteKit serves at `/components.js`. `src/app.html` loads it after the markup.

## Run it

From the repository root:

```sh
pnpm build:sveltekit   # writes static/components.js and build/
pnpm -C examples/sveltekit start
```

Then open `http://localhost:3000/`. `tests/sveltekit.test.mjs` starts the server and checks the page.
