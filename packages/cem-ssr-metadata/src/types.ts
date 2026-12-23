export type Framework = "lit" | "fast" | "stencil" | "vanilla";

export type DomComplexity = "minimal" | "full" | "client-only";

export interface SsrMetadata {
  framework: Framework;
  domComplexity: DomComplexity;
  dependencies: string[];
  needsLightDomChildren: boolean;
  needsAncestorStack: boolean;
  staticStyles?: string;
}

export interface SsrMetadataPluginOptions {
  /**
   * Where the reduced SSR manifest is written, relative to the working directory. `false` writes
   * no file. The default is `./ssr-manifest.json`.
   */
  output?: string | false;
}
