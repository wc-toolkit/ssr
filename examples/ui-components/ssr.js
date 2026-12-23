import { createPreset } from "@wc-toolkit/ssr";
import components from "./dist/ssr-components.js";
import manifest from "./ssr-manifest.json" with { type: "json" };

export const { getSsr, renderPage, head, middleware } = createPreset({ components, manifest });
