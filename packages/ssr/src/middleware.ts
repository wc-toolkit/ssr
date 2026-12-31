import type { RenderOptions, Ssr } from "./index.js";

const STALE_REPRESENTATION_HEADERS = [
  "accept-ranges",
  "content-digest",
  "content-encoding",
  "content-length",
  "content-md5",
  "content-range",
  "digest",
  "repr-digest",
  "etag",
  "last-modified",
];

function rewrittenHeaders(headers: Headers): Headers {
  const rewritten = new Headers(headers);
  for (const header of STALE_REPRESENTATION_HEADERS) rewritten.delete(header);
  return rewritten;
}

/** Renders an HTML response body. Other responses pass through unchanged. */
export async function renderResponse(ssr: Ssr, response: Response, options?: RenderOptions): Promise<Response> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") || response.body === null) return response;

  const headers = rewrittenHeaders(response.headers);
  const html = ssr.render(await response.text(), options);
  return new Response(html, { status: response.status, statusText: response.statusText, headers });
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
    return new Response(ssr.render(html), { status: event.res?.status, headers: rewrittenHeaders(headers) });
  };
}

/** Nuxt (Nitro): `nitroApp.hooks.hook("render:response", nitroRenderHook(ssr))`. Rewrites a string body in place. */
export function nitroRenderHook(ssr: Ssr): (response: { body?: unknown }) => void {
  return (response) => {
    if (typeof response.body === "string") response.body = ssr.render(response.body);
  };
}

/** Eleventy: `eleventyConfig.addTransform("ssr", eleventyTransform(ssr))`. Renders `.html` outputs only. */
export function eleventyTransform(
  ssr: Ssr,
): (content: string, outputPath: string | false | undefined) => string {
  return (content, outputPath) => (outputPath && outputPath.endsWith(".html") ? ssr.render(content) : content);
}
