---
"@wc-toolkit/ssr": minor
---

The build stubs browser globals that the bundle uses and the tier doesn't provide, for the globals that have a curated stub (`matchMedia`, `getComputedStyle`, `requestIdleCallback`, and a few others). `wc-ssr build`, `WcSsrVitePlugin`, and `WcSsrWebpackPlugin` all do this, and report the globals with no stub. Set `stubs: false` to turn it off. The doctor no longer reports a global that the bundle defines itself.
