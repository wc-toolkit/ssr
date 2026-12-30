import { createMiddleware, createStart } from "@tanstack/react-start";
import { renderResponse } from "@wc-toolkit/ssr/middleware";
import { ssrPromise } from "../lib/ssr";

const wcSsr = createMiddleware().server(async ({ next }) => {
  const result = await next();
  result.response = await renderResponse(await ssrPromise, result.response);
  return result;
});

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [wcSsr],
  };
});
