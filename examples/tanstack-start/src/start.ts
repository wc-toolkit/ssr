import { createMiddleware, createStart } from "@tanstack/react-start";
import { tanstackStartMiddleware } from "@wc-toolkit/wc-ssr/middleware";
import { ssrPromise } from "../lib/ssr";

const wcSsr = createMiddleware().server(async (options) => {
  const rewrite = tanstackStartMiddleware(await ssrPromise);
  return rewrite(options);
});

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [wcSsr],
  };
});
