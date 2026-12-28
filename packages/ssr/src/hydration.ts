/**
 * Inline script for pages that load client bundles after the server markup.
 *
 * It empties each declarative shadow root before the components run. Components
 * that render into an existing root (Lit, Stencil) would otherwise append a second
 * copy after the server markup. The cost is that the server content is replaced:
 * it is visible until the components render, then swapped out.
 *
 * Without this script, the server markup is kept and components that re-render on
 * connect replace it (FAST and LWC keep it; Lit and Stencil duplicate it).
 */
export const clearServerShadowRootsScript =
  '<script>for (const el of document.querySelectorAll("*")) if (el.shadowRoot) el.shadowRoot.replaceChildren();</script>';

export type HydrationMode = "auto" | "keep" | "replace";

/**
 * The hydration script for a page, or `""` when none is needed. `auto` (the default) returns the
 * replace script when the manifest lists a Lit or Stencil element, since those append a second copy
 * of their markup without it, and nothing otherwise. Pass the manifest that `createSsr` gets.
 */
export function hydrationScript(options: { manifest?: object | string; mode?: HydrationMode } = {}): string {
  const mode = options.mode ?? "auto";
  if (mode === "keep") return "";
  if (mode === "replace") return clearServerShadowRootsScript;
  return listsReplaceFramework(options.manifest) ? clearServerShadowRootsScript : "";
}

function listsReplaceFramework(manifest: object | string | undefined): boolean {
  if (manifest === undefined) return false;
  let entries: Record<string, { framework?: string } | null>;
  try {
    entries = typeof manifest === "string" ? JSON.parse(manifest) : manifest;
  } catch {
    return false;
  }
  return Object.values(entries).some((entry) => entry?.framework === "lit" || entry?.framework === "stencil");
}
