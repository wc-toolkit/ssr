import type { Ssr } from "./index.js";

/** Renders an HTML response body. Other responses pass through unchanged. */
export async function renderResponse(ssr: Ssr, response: Response): Promise<Response> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") || response.body === null) return response;

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  const html = ssr.render(await response.text());
  return new Response(html, { status: response.status, statusText: response.statusText, headers });
}

/** Wraps a standard `(Request) => Response` handler, such as a Next.js route handler. */
export function createRequestHandler(
  ssr: Ssr,
  handler: (request: Request) => Response | Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request) => renderResponse(ssr, await handler(request));
}

/** Astro middleware: `export const onRequest = astroMiddleware(ssr)`. */
export function astroMiddleware(
  ssr: Ssr,
): (context: unknown, next: () => Promise<Response>) => Promise<Response> {
  return async (_context, next) => renderResponse(ssr, await next());
}

/** SvelteKit hook: `export const handle = sveltekitHandle(ssr)` in `src/hooks.server.ts`. */
export function sveltekitHandle(
  ssr: Ssr,
): (input: { event: unknown; resolve: (event: any) => Promise<Response> }) => Promise<Response> {
  return async ({ event, resolve }) => renderResponse(ssr, await resolve(event));
}
