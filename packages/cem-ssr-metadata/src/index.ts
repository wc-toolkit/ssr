/**
 * The Custom Elements Manifest analyzer plugin. For cem-generator, import
 * `@wc-toolkit/cem-ssr-metadata/generator` instead.
 */
export { default, ssrMetadataAnalyzerPlugin, ssrMetadataPlugin } from "./analyzer.js";
export { reduceManifest, writeReducedManifest, type ReducedManifest } from "./reduce.js";
export type { DomComplexity, Framework, SsrMetadata, SsrMetadataPluginOptions } from "./types.js";
