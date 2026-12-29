import { readFile } from "node:fs/promises";
import { availableGlobals, browserGlobalsReferenced } from "./globals.js";

export type Tier = "minimal" | "full";

/**
 * Stubs for browser globals that components commonly use during a render, but that the shim doesn't provide.
 * A stub only has to keep the code running. Each one returns the least misleading value: no matches, no
 * computed styles, no dialogs answered. Browser behavior that a render can't reproduce is not simulated.
 */
const STUBS: Record<string, string> = {
  matchMedia: `(query) => ({ matches: false, media: String(query), onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } })`,
  getComputedStyle: `() => ({ getPropertyValue() { return ""; } })`,
  requestIdleCallback: `() => 0`,
  cancelIdleCallback: `() => {}`,
  scrollTo: `() => {}`,
  scrollBy: `() => {}`,
  alert: `() => {}`,
  confirm: `() => false`,
  prompt: `() => null`,
};

export interface StubbedBundle {
  /** The bundle with the stubs prepended. Unchanged when nothing needed a stub. */
  source: string;
  /** The globals that were stubbed. */
  stubbed: string[];
  /** Missing globals with no stub. The doctor reports these, and they still throw when their code runs. */
  uncovered: string[];
}

/**
 * Prepends stubs for the browser globals a bundle uses that the tier doesn't provide. Each stub is set only
 * when the global is still undefined, so a polyfill that the bundle or the page already defines wins.
 */
export async function stubBundle(source: string, tier: Tier): Promise<StubbedBundle> {
  const referenced = browserGlobalsReferenced(source);
  if (referenced.length === 0) return { source, stubbed: [], uncovered: [] };
  const available = await availableGlobals(tier);
  const missing = referenced.filter((name) => !available.has(name));
  const stubbed = missing.filter((name) => Object.hasOwn(STUBS, name));
  const uncovered = missing.filter((name) => !Object.hasOwn(STUBS, name));
  if (stubbed.length === 0) return { source, stubbed, uncovered };
  const prelude = stubbed
    .map((name) => `if (typeof ${name} === "undefined") globalThis.${name} = ${STUBS[name]};`)
    .join("\n");
  return { source: `${prelude}\n${source}`, stubbed, uncovered };
}

/**
 * The tier a page gets from a manifest: the full tier when any element needs it, the minimal tier otherwise.
 * This matches how the renderer chooses the tier for a document.
 */
export function tierForManifest(manifest: object | string | undefined): Tier {
  if (manifest === undefined) return "minimal";
  let entries: Record<string, { domComplexity?: string } | null>;
  try {
    entries = typeof manifest === "string" ? JSON.parse(manifest) : manifest;
  } catch {
    return "minimal";
  }
  return Object.values(entries).some((entry) => entry?.domComplexity === "full") ? "full" : "minimal";
}

/** The tier for the manifest at `path`, or the minimal tier when the file is missing or unreadable. */
export async function tierForManifestFile(path: string): Promise<Tier> {
  try {
    return tierForManifest(await readFile(path, "utf8"));
  } catch {
    return "minimal";
  }
}
