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
