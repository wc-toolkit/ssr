# Contributing to @wc-toolkit/ssr-aws-lambda-example

This example checks that the renderer works in a Lambda Node.js handler. It is tested by `tests/aws-lambda.test.mjs`, which `pnpm test` runs. Read the [example README](README.md) first.

## Layout

- `src/index.mjs`: the handler. Creates the renderer once and returns an HTTP-style response.
- `build-components.mjs`: bundles `examples/components.js` into `dist/components.js`.

## Rules

- Keep the handler free of bundler-only imports. It runs as plain Node modules, so the wasm is read from the package.
- Create the renderer outside the handler, and reuse the promise.
- Do not commit `dist/` or `node_modules/`.
