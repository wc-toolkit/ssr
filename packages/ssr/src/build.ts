import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { runDoctor } from "./doctor.js";
import { compileComponents } from "./node.js";
import { stubBundle, tierForManifestFile } from "./stubs.js";

export interface BuildArtifactOptions {
  /** The bundled component JavaScript: an IIFE that calls `customElements.define`. */
  input: string;
  /** Where to write the artifact. Missing parent directories are created. */
  output: string;
}

/**
 * Compiles a bundled component file to an artifact at build time. Load the file at startup
 * with `createSsr({ artifact })`. Returns the artifact's size in bytes. Node only.
 */
export async function buildArtifact(options: BuildArtifactOptions): Promise<number> {
  const components = await readFile(options.input, "utf8");
  const artifact = await compileComponents({ components });
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, artifact);
  return artifact.byteLength;
}

/**
 * The structural shape of an esbuild plugin. This module doesn't import esbuild, so esbuild stays
 * optional for consumers that bundle with something else.
 */
export interface EsbuildPlugin {
  name: string;
  setup(build: EsbuildPluginBuild): void;
}

interface EsbuildMessage {
  text: string;
}

interface EsbuildPluginBuild {
  initialOptions: { outfile?: string; absWorkingDir?: string; write?: boolean };
  onResolve(
    options: { filter: RegExp },
    callback: (args: { path: string }) => { path: string; namespace: string },
  ): void;
  onLoad(
    options: { filter: RegExp; namespace: string },
    callback: () => { contents: string; loader: "js" },
  ): void;
  onEnd(callback: () => Promise<{ errors?: EsbuildMessage[]; warnings?: EsbuildMessage[] } | void>): void;
}

const LIT_IS_SERVER_NAMESPACE = "wc-ssr-lit-is-server";

/**
 * An esbuild plugin for a Lit server bundle. It replaces `lit-html/is-server.js` (and the `lit` and
 * `@lit/*` copies of it) with a module that exports `isServer = true`, so components that guard
 * browser-only code with `isServer` take the server branch. Use it in the server build only.
 */
export function litServerPlugin(): EsbuildPlugin {
  return {
    name: "wc-ssr-lit-server",
    setup(build) {
      build.onResolve({ filter: /^(lit|lit-html|@lit\/[^/]+)\/is-server\.js$/ }, () => ({
        path: "is-server",
        namespace: LIT_IS_SERVER_NAMESPACE,
      }));
      build.onLoad({ filter: /.*/, namespace: LIT_IS_SERVER_NAMESPACE }, () => ({
        contents: "export const isServer = true;",
        loader: "js",
      }));
    },
  };
}

export interface BuildServerComponentsOptions {
  /** The component entry file, which calls `customElements.define`. */
  entry: string;
  /** Directory for the outputs: `ssr-components.js` and `ssr-components.wcssr`. Created when missing. */
  outDir: string;
  /** Apply `litServerPlugin()`, for Lit components built for the server. */
  lit?: boolean;
  /** Stub the browser globals the bundle uses that the tier doesn't provide. Default `true`. */
  stubs?: boolean;
  /** The SSR manifest, relative to the working directory, for the tier the stubs are chosen for. */
  manifest?: string;
}

export interface BuildServerComponentsResult {
  /** The server bundle, an IIFE that the renderer loads as its source. */
  bundle: string;
  /** The precompiled artifact, loaded with `createSsr({ artifact })`. */
  artifact: string;
  artifactBytes: number;
  /** Browser globals stubbed in the bundle. */
  stubbed: string[];
  /** Browser globals the bundle uses that have no stub. */
  uncovered: string[];
}

interface EsbuildModule {
  build(options: Record<string, unknown>): Promise<unknown>;
}

export interface WcSsrEsbuildPluginOptions {
  /** Replace Lit's `is-server` module with one that exports `isServer = true`. Default `true`. */
  lit?: boolean;
  /** Write `<bundle name>.wcssr` next to the server bundle. Default `true`. */
  artifact?: boolean;
  /** The SSR manifest, relative to the working directory. The doctor runs on it when it exists. Default `ssr-manifest.json`. */
  manifest?: string;
  /** Stub the browser globals the bundle uses that the tier doesn't provide. Default `true`. */
  stubs?: boolean;
}

/**
 * An esbuild plugin for the server build of components. It does what `WcSsrVitePlugin` and `WcSsrWebpackPlugin`
 * do: it sets Lit's `isServer` flag, stubs the browser globals the tier doesn't provide, writes the artifact next
 * to the bundle, and runs the doctor. Use it with `outfile`, a single output file, and `write` left on.
 */
export function wcSsrEsbuildPlugin(options: WcSsrEsbuildPluginOptions = {}): EsbuildPlugin {
  const lit = options.lit ?? true;
  const writeArtifact = options.artifact ?? true;
  const stubs = options.stubs ?? true;
  const manifestPath = options.manifest ?? "ssr-manifest.json";
  return {
    name: "wc-ssr",
    setup(build) {
      if (lit) litServerPlugin().setup(build);
      build.onEnd(async () => {
        const { outfile, absWorkingDir, write } = build.initialOptions;
        if (outfile === undefined) {
          return { errors: [{ text: "wc-ssr: the server bundle must be one file. Set outfile, not outdir, and avoid code splitting." }] };
        }
        if (write === false) return { errors: [{ text: "wc-ssr: the server bundle must be written to disk. Leave write on." }] };

        const cwd = absWorkingDir ?? process.cwd();
        const bundle = resolve(cwd, outfile);
        const errors: EsbuildMessage[] = [];
        const warnings: EsbuildMessage[] = [];
        let source = await readFile(bundle, "utf8");

        if (stubs) {
          const tier = await tierForManifestFile(resolve(cwd, manifestPath));
          const result = await stubBundle(source, tier);
          if (result.stubbed.length > 0) {
            source = result.source;
            await writeFile(bundle, source);
          }
          for (const name of result.uncovered) {
            warnings.push({ text: `wc-ssr: ${name} is used but has no stub, so code that reaches it throws during the render` });
          }
        }

        if (writeArtifact) {
          try {
            const bytes = await compileComponents({ components: source });
            await writeFile(join(dirname(bundle), `${basename(bundle, ".js")}.wcssr`), Buffer.from(bytes));
          } catch (error) {
            errors.push({ text: `wc-ssr: ${(error as Error).message}` });
          }
        }

        const manifest = resolve(cwd, manifestPath);
        if (existsSync(manifest)) {
          for (const finding of await runDoctor({ manifest, components: bundle, componentsSource: source })) {
            if (finding.level === "error") errors.push({ text: `wc-ssr: ${finding.message}` });
            else if (finding.level === "warn" || finding.level === "info") warnings.push({ text: `wc-ssr: ${finding.message}` });
          }
        }
        return { errors, warnings };
      });
    },
  };
}

/**
 * Bundles components for the server as one IIFE, with the Lit `isServer` alias when `lit` is set,
 * then compiles the bundle to an artifact. Needs `esbuild`, which is an optional peer dependency.
 * Node only.
 */
export async function buildServerComponents(options: BuildServerComponentsOptions): Promise<BuildServerComponentsResult> {
  const specifier = "esbuild";
  let esbuild: EsbuildModule;
  try {
    esbuild = (await import(specifier)) as EsbuildModule;
  } catch {
    throw new Error("buildServerComponents needs esbuild. Install it with `npm install -D esbuild`.");
  }
  const bundle = join(options.outDir, "ssr-components.js");
  const artifact = join(options.outDir, "ssr-components.wcssr");
  await mkdir(options.outDir, { recursive: true });
  await esbuild.build({
    entryPoints: [options.entry],
    bundle: true,
    format: "iife",
    outfile: bundle,
    logLevel: "warning",
    minify: true,
    plugins: options.lit ? [litServerPlugin()] : [],
  });
  let stubbed: string[] = [];
  let uncovered: string[] = [];
  if (options.stubs !== false) {
    const tier = await tierForManifestFile(options.manifest ?? "ssr-manifest.json");
    const result = await stubBundle(await readFile(bundle, "utf8"), tier);
    if (result.stubbed.length > 0) await writeFile(bundle, result.source);
    stubbed = result.stubbed;
    uncovered = result.uncovered;
  }
  const artifactBytes = await buildArtifact({ input: bundle, output: artifact });
  return { bundle, artifact, artifactBytes, stubbed, uncovered };
}
