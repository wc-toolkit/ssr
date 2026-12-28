---
"@wc-toolkit/ssr": minor
---

Warn when a render finds a custom element that the manifest doesn't list, so it is left for the client. The warning is printed once per tag through `console.warn`. Set the new `onWarning` option to a function to receive it instead, or to `false` to turn it off. It applies only when a manifest is given.
