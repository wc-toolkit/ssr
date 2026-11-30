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
export function astroMiddleware(ssr: Ssr): (context: unknown, next: () => Promise<Response>) => Promise<Response> {
  return async (_context, next) => renderResponse(ssr, await next());
}

/** SvelteKit hook: `export const handle = sveltekitHandle(ssr)` in `src/hooks.server.ts`. */
export function sveltekitHandle(
  ssr: Ssr,
): (input: { event: unknown; resolve: (event: any) => Promise<Response> }) => Promise<Response> {
  return async ({ event, resolve }) => renderResponse(ssr, await resolve(event));
}

/** TanStack Start: the `.server` function of a request middleware. Rewrites the downstream response. */
export function tanstackStartMiddleware(
  ssr: Ssr,
): (options: { next: () => Promise<{ response: Response }> }) => Promise<{ response: Response }> {
  return async ({ next }) => {
    const result = await next();
    result.response = await renderResponse(ssr, result.response);
    return result;
  };
}

interface SolidStartEvent {
  res?: { headers: Headers; status?: number };
}

/**
 * SolidStart (H3) middleware: an entry in `createMiddleware([solidStartMiddleware(ssr)])`.
 * SolidStart's `next()` resolves to `{ body }` with the status and headers on `event.res`,
 * so this reads the body and returns a new `Response` for HTML.
 */
export function solidStartMiddleware(
  ssr: Ssr,
): (event: SolidStartEvent, next: () => Promise<{ body?: unknown }>) => Promise<unknown> {
  return async (event, next) => {
    const result = await next();
    const headers = event.res?.headers ?? new Headers();
    if (!(headers.get("content-type") ?? "").includes("text/html") || result.body === undefined) return result;

    const html = await new Response(result.body as BodyInit).text();
    const outHeaders = new Headers(headers);
    outHeaders.delete("content-length");
    return new Response(ssr.render(html), { status: event.res?.status, headers: outHeaders });
  };
}

/** Nuxt (Nitro): `nitroApp.hooks.hook("render:response", nitroRenderHook(ssr))`. Rewrites a string body in place. */
export function nitroRenderHook(ssr: Ssr): (response: { body?: unknown }) => void {
  return (response) => {
    if (typeof response.body === "string") response.body = ssr.render(response.body);
  };
}

/** Eleventy: `eleventyConfig.addTransform("wc-ssr", eleventyTransform(ssr))`. Renders `.html` outputs only. */
export function eleventyTransform(
  ssr: Ssr,
): (content: string, outputPath: string | false | undefined) => string {
  return (content, outputPath) => (outputPath && outputPath.endsWith(".html") ? ssr.render(content) : content);
}
