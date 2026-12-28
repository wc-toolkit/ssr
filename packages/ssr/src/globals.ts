import { BROWSER_GLOBALS } from "./browser-globals.js";
import { createSsr } from "./node.js";

const KNOWN = new Set(BROWSER_GLOBALS);

// Lowercase globals that code uses bare, as a value or a function. Other lowercase names are common
// local variables in minified code (`parent`, `origin`, `stop`), so a bare one doesn't count as a use.
const BARE_LOWERCASE_GLOBALS = new Set([
  "alert", "atob", "btoa", "cancelAnimationFrame", "cancelIdleCallback", "clearInterval", "clearTimeout",
  "confirm", "createImageBitmap", "crypto", "customElements", "devicePixelRatio", "document", "fetch",
  "getComputedStyle", "getSelection", "globalThis", "history", "innerHeight", "innerWidth",
  "localStorage", "location", "matchMedia", "navigator", "performance", "prompt", "queueMicrotask",
  "requestAnimationFrame", "requestIdleCallback", "screen", "scrollBy", "scrollTo", "self",
  "sessionStorage", "setInterval", "setTimeout", "structuredClone", "visualViewport", "window",
]);

// Comments and string or template literals are removed before the scan, so names in them don't count.
// A regex literal can still confuse this; the scan may then miss a reference, but it reports nothing it
// didn't see.
const LITERALS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;

// A bare name not preceded by `.` (a property) and not followed by `:` (an object key). A `typeof` operand is
// a feature test, not a use, so it is skipped.
const BARE_NAME = /(?<![\w$.])(?<!typeof\s{1,8})([A-Za-z_$][\w$]*)(?![\w$])(?!\s*:)/g;

// `window.X`, `self.X`, or `globalThis.X`, with the same feature-test exclusion.
const GLOBAL_OBJECT_MEMBER = /(?<!typeof\s{1,8})\b(?:window|self|globalThis)\s*\.\s*([A-Za-z_$][\w$]*)/g;

/**
 * The browser globals a bundle references, found by reading its code. A reference is a use, not a feature
 * test, so `typeof X` is not counted. Names declared in the bundle are not counted either.
 */
export function browserGlobalsReferenced(source: string): string[] {
  const code = source.replace(LITERALS, " ");
  const declared = new Set([...code.matchAll(/\b(?:var|let|const|function|class)\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
  // A global the bundle assigns (a polyfill or a stub) is defined by the bundle, not missing.
  for (const match of code.matchAll(/\b(?:globalThis|window|self)\s*\.\s*([A-Za-z_$][\w$]*)\s*=(?!=)/g)) declared.add(match[1]);
  const found = new Set<string>();
  for (const match of code.matchAll(BARE_NAME)) {
    const name = match[1];
    if (!KNOWN.has(name) || declared.has(name)) continue;
    const isConstructor = /^[A-Z]/.test(name);
    if (isConstructor || BARE_LOWERCASE_GLOBALS.has(name)) found.add(name);
  }
  for (const match of code.matchAll(GLOBAL_OBJECT_MEMBER)) {
    if (KNOWN.has(match[1]) && !declared.has(match[1])) found.add(match[1]);
  }
  return [...found].sort();
}

/**
 * The browser globals the renderer provides on a tier, measured by rendering a probe component. The probe
 * runs in the same runtime as a real component, so it reports what the shim really defines.
 */
export async function availableGlobals(tier: "minimal" | "full"): Promise<Set<string>> {
  const components = `const names = ${JSON.stringify(BROWSER_GLOBALS)};
customElements.define("wc-probe", class extends HTMLElement {
  connectedCallback() {
    const have = names.filter((name) => typeof globalThis[name] !== "undefined");
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = "<pre>" + JSON.stringify(have) + "</pre>";
  }
});`;
  const manifest = {
    "wc-probe": { framework: "vanilla", domComplexity: tier, dependencies: [], needsLightDomChildren: false, needsAncestorStack: false },
  };
  const ssr = await createSsr({ components, manifest, onWarning: false });
  const html = ssr.render("<wc-probe></wc-probe>");
  const json = /<pre>([\s\S]*?)<\/pre>/.exec(html)?.[1];
  return new Set(json ? (JSON.parse(json) as string[]) : []);
}
