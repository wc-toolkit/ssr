import { readFile } from "node:fs/promises";
import { availableGlobals, browserGlobalsReferenced } from "./globals.js";
import { createSsr } from "./node.js";

export interface DoctorOptions {
  /** The SSR manifest, `ssr-manifest.json`. */
  manifest: string;
  /** The server bundle's path, as built by `wc-ssr build`. Ignored when `componentsSource` is given. */
  components: string;
  /** The server bundle's text, for a build tool that has it in memory. */
  componentsSource?: string;
  /** A page to render as a check. Optional. */
  html?: string;
}

export interface Finding {
  level: "ok" | "info" | "warn" | "error";
  message: string;
}

// Minifiers may write the tag in backticks (webpack does), so all three quote styles count.
const DEFINE_CALL = /customElements\.define\(\s*["'`]([a-z][a-z0-9]*-[a-z0-9-]*)["'`]/g;
const FULL_TIER_RENDER_MS = "about 9 ms";

/**
 * Checks that a manifest, a server bundle, and optionally a page work together, and reports what
 * a developer would otherwise find by trial and error. Reads files and renders the page; it does
 * not change anything.
 */
export async function runDoctor(options: DoctorOptions): Promise<Finding[]> {
  const findings: Finding[] = [];

  let manifest: Record<string, { domComplexity?: string }>;
  let manifestText: string;
  try {
    manifestText = await readFile(options.manifest, "utf8");
  } catch {
    return [{ level: "error", message: `manifest not found: ${options.manifest}. Run your CEM generator, or pass --manifest.` }];
  }
  try {
    manifest = JSON.parse(manifestText) as typeof manifest;
  } catch (error) {
    return [{ level: "error", message: `manifest is not valid JSON: ${(error as Error).message}` }];
  }
  const manifestTags = Object.keys(manifest);
  findings.push({ level: "ok", message: `manifest lists ${manifestTags.length} element(s)` });

  let components: string;
  if (options.componentsSource !== undefined) {
    components = options.componentsSource;
  } else {
    try {
      components = await readFile(options.components, "utf8");
    } catch {
      return [...findings, { level: "error", message: `server bundle not found: ${options.components}. Run wc-ssr build.` }];
    }
  }
  const bundleTags = new Set([...components.matchAll(DEFINE_CALL)].map((match) => match[1]));
  if (bundleTags.size === 0) {
    findings.push({ level: "warn", message: "no literal customElements.define calls found in the bundle, so tags are not checked against it" });
  } else {
    for (const tag of manifestTags) {
      if (!bundleTags.has(tag)) {
        findings.push({ level: "warn", message: `<${tag}> is in the manifest but the bundle does not define it` });
      }
    }
    for (const tag of bundleTags) {
      if (!manifest[tag]) {
        findings.push({ level: "info", message: `<${tag}> is defined but not in the manifest, so it renders on the client` });
      }
    }
  }

  const full = manifestTags.filter((tag) => manifest[tag]?.domComplexity === "full");
  if (full.length > 0) {
    findings.push({
      level: "info",
      message: `${full.length} element(s) need the full tier (${full.join(", ")}). Any page that renders one of them takes ${FULL_TIER_RENDER_MS} per render, and so do the other elements on that page.`,
    });
  }

  const referenced = browserGlobalsReferenced(components);
  if (referenced.length > 0) {
    const tier = full.length > 0 ? "full" : "minimal";
    const available = await availableGlobals(tier);
    const missing = referenced.filter((name) => !available.has(name));
    if (missing.length > 0) {
      findings.push({
        level: "warn",
        message: `the bundle uses ${missing.length} browser global(s) that the ${tier} tier does not provide: ${missing.join(", ")}. Code that reaches one of them throws during the render.`,
      });
    }
  }

  if (options.html !== undefined) {
    let html: string;
    try {
      html = await readFile(options.html, "utf8");
    } catch {
      return [...findings, { level: "error", message: `page not found: ${options.html}` }];
    }
    const warnings: string[] = [];
    try {
      const ssr = await createSsr({
        components,
        manifest: manifestText,
        onWarning: (message) => warnings.push(message),
      });
      ssr.render(html);
      findings.push({ level: "ok", message: `the page renders` });
    } catch (error) {
      findings.push({ level: "error", message: `the page does not render: ${(error as Error).message}` });
    }
    for (const message of warnings) findings.push({ level: "warn", message });
  }

  return findings;
}
