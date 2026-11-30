import { createRequestHandler } from "@wc-toolkit/wc-ssr/middleware";
import { ssrPromise } from "@/lib/ssr";

const page = () =>
  new Response(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Next.js with wc-ssr</title>
  </head>
  <body>
    <h1>Home from Next.js</h1>
    <acme-counter start="3"></acme-counter>
    <script src="/components.js"></script>
  </body>
</html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );

export async function GET(request: Request) {
  return createRequestHandler(await ssrPromise, page)(request);
}
