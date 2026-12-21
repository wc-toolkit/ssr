import { createMiddleware } from "@solidjs/start/middleware";
import { solidStartMiddleware } from "@wc-toolkit/ssr/middleware";
import { ssrPromise } from "../../lib/ssr";

export default createMiddleware([
  async (event, next) => {
    const wcSsr = solidStartMiddleware(await ssrPromise);
    return wcSsr(event, next);
  },
]);
