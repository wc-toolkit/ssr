# Vite components

Server bundle for components built with Vite, for `@wc-toolkit/ssr`. Vite compiles and bundles the components in library mode with the `iife` format. `wcSsrVitePlugin` then compiles the artifact from that bundle and runs the doctor.

- `wc/components.js` defines `<vite-counter>`. It reads Lit's `isServer` flag, the way a Lit component's guard does.
- `vite.server.config.js` builds the bundle with `wcSsrVitePlugin` from `@wc-toolkit/ssr/vite`. The plugin replaces `lit-html/is-server.js` with `isServer = true`, so the guarded branch runs on the server. Without it the build fails to resolve that import.
- `pnpm build` runs Vite through its build function in `build.mjs`. The plugin writes `dist/ssr-components.wcssr` after the bundle, and runs the doctor if a manifest is present.

The server build's output is one IIFE file, `dist/ssr-components.js`, which the renderer loads as its components source. Vite's library mode writes one file per format, so the `fileName` function sets the exact name the artifact step reads.

The check is `tests/vite-components.test.mjs` in the repository root, which renders from both the bundle and the artifact.
