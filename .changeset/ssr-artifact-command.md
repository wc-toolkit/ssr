---
"@wc-toolkit/ssr": minor
---

Add `wc-ssr artifact <bundle>`, which compiles a server bundle that another build tool wrote, such as a Vite library-mode IIFE, into `ssr-components.wcssr`. It runs the doctor when a manifest is present. Use it instead of `wc-ssr build` when Vite or another bundler already produces the components.
