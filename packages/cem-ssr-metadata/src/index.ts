/**
 * The Custom Elements Manifest analyzer plugin. For cem-generator, import
 * `@wc-toolkit/cem-ssr-metadata/generator` instead.
 */
export { default, ssrMetadataPlugin } from "./analyzer.js";
export type { DomComplexity, Framework, SsrMetadata } from "./types.js";
