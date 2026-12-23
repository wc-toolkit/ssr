// Compile-time regression checks for the public API. Run by `pnpm typecheck`.
import { createPreset, createSsr, type Preset, type ProfiledSsr, type Ssr, type SsrOptions } from "../src/index.js";
import {
  astroMiddleware,
  createRequestHandler,
  eleventyTransform,
  nitroRenderHook,
  renderResponse,
  solidStartMiddleware,
  tanstackStartMiddleware,
} from "../src/middleware.js";

// A hand-written Ssr from before renderProfiled existed must still be accepted everywhere Ssr is.
const handwritten: Ssr = { render: (html: string) => html };
const wrapped = astroMiddleware(handwritten);
const handler = createRequestHandler(handwritten, () => new Response("ok"));
const rendered = renderResponse(handwritten, new Response("ok"));

// The base interface does not promise timing support.
// @ts-expect-error a plain Ssr has no renderProfiled
void handwritten.renderProfiled;
// @ts-expect-error a plain Ssr is not a ProfiledSsr
const notProfiled: ProfiledSsr = handwritten;

export async function compat(options: SsrOptions): Promise<void> {
  const preset: Preset = createPreset({ components: "", manifest: {} });
  void [await preset.renderPage("<p></p>", { state: {} }), preset.head(), await preset.middleware.response(new Response())];
  const ssr: Ssr = await createSsr(options);
  const profiled: ProfiledSsr = await createSsr(options);
  const { html, profile }: { html: string; profile: { host: { wasmMs: number }; stages: object } } =
    profiled.renderProfiled("<p></p>");
  void [ssr.render("<p></p>"), html, profile.host.wasmMs, notProfiled, wrapped, handler, rendered];
void [tanstackStartMiddleware(handwritten), solidStartMiddleware(handwritten), nitroRenderHook(handwritten), eleventyTransform(handwritten)];
}
