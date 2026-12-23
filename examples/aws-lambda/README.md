# @wc-toolkit/ssr-aws-lambda-example

A Node.js handler that server-renders Web Components with `@wc-toolkit/ssr` for AWS Lambda. Use it as a reference for running the renderer on Lambda without a bundler.

## What it shows

- `src/index.mjs` exports `handler`. It creates the renderer once, outside the handler, and reuses it across warm invocations.
- `build-components.mjs` bundles `examples/components.js` into `dist/components.js`, which the handler reads at startup.

## Run it

From the repository root:

```sh
pnpm build                                  # builds the packages and this example's bundle
pnpm -C examples/aws-lambda build:components
```

The handler is a plain function, so call it from Node:

```js
const { handler } = await import("./examples/aws-lambda/src/index.mjs");
const response = await handler({ rawPath: "/" });
```

## Deploy

Use a Lambda Node.js runtime with an HTTP front end (a Function URL or API Gateway). Include `node_modules/@wc-toolkit/ssr` and `dist/components.js` in the deployment package, because the wasm file is read from the package at runtime. This example isn't deployed by the repository, and the deployment steps aren't tested here.

## Notes

- The renderer loads its wasm from the package in Node, so no `wasm` option is needed.
- For faster cold starts, precompile the bundle with `buildArtifact` and pass `artifact` to `createSsr`. See the [host README](../../packages/ssr/README.md#precompiled-components).
