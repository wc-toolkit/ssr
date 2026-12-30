---
"@wc-toolkit/ssr": minor
---

Add `wc-ssr init`, which writes a starter component, a starter server, and the build config for the bundler you use (`--bundler none|vite|webpack|esbuild`). It adds `ssr:build` and `ssr:start` scripts to `package.json`, keeps existing scripts and files unless `--force` is given, and prints the packages to install.
