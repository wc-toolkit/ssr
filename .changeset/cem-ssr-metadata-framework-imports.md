---
"@wc-toolkit/cem-ssr-metadata": patch
---

Classify a class as `full` when its file imports Preact, Solid (`solid-js`, `solid-element`), Svelte, or Vue, since those runtimes need a real DOM tree. Previously these classes were `minimal` unless they used a DOM API. A manual `@ssr` tag still overrides the detected mode.
