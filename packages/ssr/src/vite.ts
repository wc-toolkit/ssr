import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { buildArtifact } from "./build.js";
import { runDoctor, type Finding } from "./doctor.js";

export interface WcSsrVitePluginOptions {
  /** Replace Lit's `is-server` module with one that exports `isServer = true`. Default `true`. */
  lit?: boolean;
  /** Write `<bundle name>.wcssr` next to the server bundle. Default `true`. */
  artifact?: boolean;
  /** The SSR manifest, relative to the project root. The doctor runs on it when it exists. Default `ssr-manifest.json`. */
  manifest?: string;
}

/**
 * The structural shape of a Vite plugin: the hooks this plugin uses. Typed here so that `vite` stays
 * out of this package's dependencies.
 */
export interface WcSsrVitePlugin {
  name: string;
  enforce: "pre";
  configResolved(config: { root: string; build: { outDir: string } }): void;
  resolveId(source: string): string | undefined;
  load(id: string): string | undefined;
  generateBundle(options: unknown, bundle: Record<string, { type: string; fileName: string }>): void;
  writeBundle(): Promise<void>;
}

const LIT_IS_SERVER = /^(lit|lit-html|@lit\/[^/]+)\/is-server\.js$/;
const LIT_IS_SERVER_ID = "\0wc-ssr:lit-is-server";

/**
 * A Vite plugin for the server build of components. It sets Lit's `isServer` flag to true, and after
 * the bundle is written it compiles the artifact next to it and runs the doctor on the manifest.
 * Use it in a Vite config that builds the server bundle in library mode with `formats: ["iife"]`,
 * which must produce one chunk.
 */
export function wcSsrVitePlugin(options: WcSsrVitePluginOptions = {}): WcSsrVitePlugin {
  const useLit = options.lit ?? true;
  const writeArtifact = options.artifact ?? true;
  const manifestPath = options.manifest ?? "ssr-manifest.json";
  let root = process.cwd();
  let outDir = "dist";
  let bundleFile: string | undefined;

  return {
    name: "wc-ssr",
    enforce: "pre",

    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },

    resolveId(source) {
      if (useLit && LIT_IS_SERVER.test(source)) return LIT_IS_SERVER_ID;
      return undefined;
    },

    load(id) {
      if (id === LIT_IS_SERVER_ID) return "export const isServer = true;";
      return undefined;
    },

    generateBundle(_options, bundle) {
      bundleFile = undefined;
      if (!writeArtifact) return;
      const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
      if (chunks.length !== 1) {
        throw new Error(
          `wc-ssr: the server bundle must be one chunk, but this build wrote ${chunks.length}. Use library mode with formats: ["iife"], and avoid dynamic imports in the components entry.`,
        );
      }
      bundleFile = chunks[0].fileName;
    },

    async writeBundle() {
      if (bundleFile === undefined) return;
      const bundle = join(outDir, bundleFile);
      const artifact = join(outDir, `${basename(bundleFile, ".js")}.wcssr`);
      const bytes = await buildArtifact({ input: bundle, output: artifact });
      console.log(`wc-ssr: wrote ${artifact} (${bytes} bytes)`);

      const manifest = resolve(root, manifestPath);
      if (!existsSync(manifest)) return;
      const findings = await runDoctor({ manifest, components: bundle });
      for (const finding of findings) console.log(`wc-ssr: ${label(finding)}`);
      const failed = findings.some((finding) => finding.level === "error");
      if (failed) throw new Error("wc-ssr: the doctor found errors in the server bundle and manifest.");
    },
  };
}

function label(finding: Finding): string {
  return `${finding.level}: ${finding.message}`;
}
