---
"@wc-toolkit/ssr": minor
---

Add `wcSsrEsbuildPlugin` from `@wc-toolkit/ssr/build`. In an esbuild build of the server bundle, it sets Lit's `isServer` flag, stubs the browser globals the tier doesn't provide, writes `<bundle name>.wcssr` next to the bundle, and runs the doctor. It fails the build on doctor errors and artifact failures, and returns the doctor's warnings to esbuild. It needs one output file.
