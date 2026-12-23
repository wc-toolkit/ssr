import type { ProfiledSsr, RenderOptions, SsrOptions } from "./index.js";
import { clearServerShadowRootsScript } from "./hydration.js";
import { renderResponse } from "./middleware.js";

export type PresetOptions = Omit<SsrOptions, "state">;

export interface PresetRenderOptions extends RenderOptions {
  /** Uses this wasm module for the render instead of the preset's own. */
  wasm?: SsrOptions["wasm"];
}

export interface Preset {
  /** The renderer for `wasm`, created on first use and reused. Rejects if the options are invalid. */
  getSsr(wasm?: SsrOptions["wasm"]): Promise<ProfiledSsr>;
  /** Renders every declared custom element in `html`. */
  renderPage(html: string, options?: PresetRenderOptions): Promise<string>;
  /** The hydration script to place before the client bundles. See `clearServerShadowRootsScript`. */
  head(): string;
  middleware: {
    /** Rewrites an HTML response body. Other responses pass through unchanged. */
    response(response: Response, options?: { wasm?: SsrOptions["wasm"] }): Promise<Response>;
  };
}

const defaultKey = Symbol("default wasm");

/**
 * Builds a `Preset` on top of a `createSsr` implementation. The entry points pass their own:
 * the Node entry loads the bundled wasm, the main entry requires `wasm`.
 */
export function createPresetWith(
  create: (options: SsrOptions) => Promise<ProfiledSsr>,
): (options: PresetOptions) => Preset {
  return (options) => {
    const renderers = new Map<object | symbol, Promise<ProfiledSsr>>();

    const getSsr = (wasm: SsrOptions["wasm"] = options.wasm) => {
      const key = wasm ?? defaultKey;
      let ssr = renderers.get(key);
      if (!ssr) {
        ssr = create({ ...options, wasm });
        renderers.set(key, ssr);
        ssr.catch(() => renderers.delete(key));
      }
      return ssr;
    };

    return {
      getSsr,
      async renderPage(html, renderOptions) {
        const ssr = await getSsr(renderOptions?.wasm);
        return ssr.render(html, { state: renderOptions?.state });
      },
      head: () => clearServerShadowRootsScript,
      middleware: {
        async response(response, middlewareOptions) {
          return renderResponse(await getSsr(middlewareOptions?.wasm), response);
        },
      },
    };
  };
}
