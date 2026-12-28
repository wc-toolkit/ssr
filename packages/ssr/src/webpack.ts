import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileComponents } from "./node.js";
import { runDoctor, type Finding } from "./doctor.js";
import { stubBundle, tierForManifestFile } from "./stubs.js";

export interface WcSsrWebpackPluginOptions {
  /** Replace Lit's `is-server` module with one that exports `isServer = true`. Default `true`. */
  lit?: boolean;
  /** Emit `<bundle name>.wcssr` next to the server bundle. Default `true`. */
  artifact?: boolean;
  /** The SSR manifest, relative to the webpack context. The doctor runs on it when it exists. Default `ssr-manifest.json`. */
  manifest?: string;
  /** Stub the browser globals the bundle uses that the tier doesn't provide. Default `true`. */
  stubs?: boolean;
}

/**
 * The structural shape of the webpack pieces this plugin uses. Typed here so that `webpack` stays out
 * of this package's dependencies.
 */
interface WebpackLike {
  NormalModuleReplacementPlugin: new (test: RegExp, newResource: string) => { apply(compiler: CompilerLike): void };
  WebpackError: new (message: string) => Error;
  Compilation: { PROCESS_ASSETS_STAGE_REPORT: number };
  sources: { RawSource: new (source: string | Buffer) => unknown };
}

interface AssetLike {
  name: string;
  source: { source(): string | Buffer };
}

interface CompilationLike {
  errors: Error[];
  warnings: Error[];
  hooks: {
    processAssets: {
      tapPromise(options: { name: string; stage: number }, callback: () => Promise<void>): void;
    };
  };
  getAssets(): AssetLike[];
  emitAsset(name: string, source: unknown): void;
  updateAsset(name: string, source: unknown): void;
}

interface CompilerLike {
  context: string;
  webpack: WebpackLike;
  hooks: { thisCompilation: { tap(name: string, callback: (compilation: CompilationLike) => void): void } };
}

const NAME = "WcSsrWebpackPlugin";
const LIT_IS_SERVER = /^(lit|lit-html|@lit\/[^/]+)\/is-server\.js$/;
const LIT_IS_SERVER_FILE = fileURLToPath(new URL("../lit/is-server.js", import.meta.url));

/**
 * A webpack plugin for the server build of components. It replaces Lit's `is-server` module with one that
 * sets the flag to true. It then compiles the artifact from the single JavaScript asset, and runs the
 * doctor on the manifest when one exists. The build must emit one JavaScript file: a single chunk, with
 * `output.library` set to `{ type: "var" }` or another classic-script form, and no code splitting.
 */
export class WcSsrWebpackPlugin {
  private readonly options: Required<WcSsrWebpackPluginOptions>;

  constructor(options: WcSsrWebpackPluginOptions = {}) {
    this.options = {
      lit: options.lit ?? true,
      artifact: options.artifact ?? true,
      manifest: options.manifest ?? "ssr-manifest.json",
      stubs: options.stubs ?? true,
    };
  }

  apply(compiler: CompilerLike): void {
    const { webpack } = compiler;
    if (this.options.lit) {
      new webpack.NormalModuleReplacementPlugin(LIT_IS_SERVER, LIT_IS_SERVER_FILE).apply(compiler);
    }

    compiler.hooks.thisCompilation.tap(NAME, (compilation) => {
      compilation.hooks.processAssets.tapPromise(
        { name: NAME, stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT },
        () => this.process(compiler, compilation),
      );
    });
  }

  private async process(compiler: CompilerLike, compilation: CompilationLike): Promise<void> {
    const { webpack } = compiler;
    const scripts = compilation.getAssets().filter((asset) => asset.name.endsWith(".js"));
    if (scripts.length !== 1) {
      compilation.errors.push(
        new webpack.WebpackError(
          `${NAME}: the server build must emit one JavaScript file, but it emitted ${scripts.length}. Use a single chunk (no code splitting) and a classic-script output.library.`,
        ),
      );
      return;
    }

    const [script] = scripts;
    let components = String(script.source.source());
    if (this.options.stubs) {
      const tier = await tierForManifestFile(resolve(compiler.context, this.options.manifest));
      const result = await stubBundle(components, tier);
      if (result.stubbed.length > 0) {
        components = result.source;
        compilation.updateAsset(script.name, new webpack.sources.RawSource(components));
      }
      for (const name of result.uncovered) {
        compilation.warnings.push(
          new webpack.WebpackError(`${NAME}: ${name} is used but has no stub, so code that reaches it throws during the render`),
        );
      }
    }
    if (this.options.artifact) {
      try {
        const bytes = await compileComponents({ components });
        compilation.emitAsset(`${script.name.replace(/\.js$/, "")}.wcssr`, new webpack.sources.RawSource(Buffer.from(bytes)));
      } catch (error) {
        compilation.errors.push(new webpack.WebpackError(`${NAME}: ${(error as Error).message}`));
        return;
      }
    }

    const manifest = resolve(compiler.context, this.options.manifest);
    if (!existsSync(manifest)) return;
    const findings = await runDoctor({ manifest, components: script.name, componentsSource: components });
    for (const finding of findings) report(compilation, webpack, finding);
  }
}

function report(compilation: CompilationLike, webpack: WebpackLike, finding: Finding): void {
  const error = new webpack.WebpackError(`${NAME}: ${finding.message}`);
  if (finding.level === "error") compilation.errors.push(error);
  else if (finding.level === "warn" || finding.level === "info") compilation.warnings.push(error);
}
