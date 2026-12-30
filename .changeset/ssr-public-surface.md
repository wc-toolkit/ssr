---
"@wc-toolkit/ssr": minor
"@wc-toolkit/cem-ssr-metadata": minor
---

Trim the public surface. `@wc-toolkit/ssr`: `litServerPlugin` is no longer exported, since `wcSsrEsbuildPlugin` sets the Lit flag by default. `@wc-toolkit/cem-ssr-metadata`: the `ssrMetadataPlugin` alias and the default export are removed; import `ssrMetadataAnalyzerPlugin` or `ssrMetadataGeneratorPlugin`. The package READMEs now name each import path's exports, and mark cem-generator as the recommended manifest plugin.
