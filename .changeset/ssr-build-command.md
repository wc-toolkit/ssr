---
"@wc-toolkit/ssr": minor
---

Add the `wc-ssr build` command, which bundles components for the server and writes a precompiled artifact in one step. Pass `--lit` to alias Lit's `isServer` flag to `true`. The same steps are available from code as `buildServerComponents`, and the Lit alias as `litServerPlugin`, both from `@wc-toolkit/ssr/build`. The command needs `esbuild`, an optional peer dependency.
