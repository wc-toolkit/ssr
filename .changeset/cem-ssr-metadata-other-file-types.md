---
"@wc-toolkit/cem-ssr-metadata": minor
---

The generator entry gives `full` to any element declared from a file that isn't JavaScript or TypeScript, such as a `.svelte` or `.vue` file, and reads its dependencies from the markup. Previously only `.svelte` was recognized. Elements from script files without metadata are still left to the class rules.

Ship the SSR manifest's JSON Schema at `@wc-toolkit/cem-ssr-metadata/ssr-manifest.schema.json`, for editor completion and validation.
