# @wc-toolkit/wc-ssr-eleventy-example

An Eleventy site that server-renders Web Components at build time. `eleventy.config.mjs` adds the `eleventyTransform` from `@wc-toolkit/wc-ssr/middleware` to every `.html` output.

## Run it

From the repository root:

```sh
pnpm build:eleventy   # writes public/components.js and _site/
```

`_site/index.html` contains `<acme-counter>` with Declarative Shadow DOM, and `_site/components.js` is the browser bundle.

`tests/eleventy.test.mjs` checks the built page.
