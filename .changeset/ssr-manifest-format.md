---
"@wc-toolkit/ssr": patch
"@wc-toolkit/cem-ssr-metadata": patch
---

The SSR manifest is a JSON object keyed by tag name: `{ "my-card": { "framework": "vanilla", ... } }`. It replaces the Custom Elements Manifest-shaped `{ schemaVersion, modules: [{ declarations: [{ tagName, "x-ssr" }] }] }`. `reduceManifest` and the files the plugin writes use the new shape.
