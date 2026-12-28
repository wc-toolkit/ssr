# Webpack components

Server bundle for components built with webpack, for `@wc-toolkit/ssr`. webpack compiles and bundles the components into one classic script, and `WcSsrWebpackPlugin` from `@wc-toolkit/ssr/webpack` does the server-build steps.

- `wc/components.js` defines `<webpack-counter>`. It reads Lit's `isServer` flag, the way a Lit component's guard does.
- `webpack.server.config.mjs` builds one chunk, with `output.library` set to a `var`, so the output is a plain script. `LimitChunkCountPlugin` enforces the single chunk.
- The plugin replaces `lit-html/is-server.js` with `isServer = true`, writes `dist/ssr-components.wcssr` after the build, and reports the doctor's findings as webpack warnings and errors when a manifest is present.

`pnpm build` writes `dist/ssr-components.js` and `dist/ssr-components.wcssr`. The check is `tests/webpack-components.test.mjs` in the repository root, and `tests/webpack-plugin.test.mjs` covers the plugin's failure cases.
