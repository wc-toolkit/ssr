import { fileURLToPath } from "node:url";
import { ssrMetadataGeneratorPlugin } from "@wc-toolkit/cem-ssr-metadata/generator";

export default {
  tsConfigPath: fileURLToPath(new URL("examples/tsconfig.manifest.json", import.meta.url)),
  outdir: "examples/manifest",
  outfile: "custom-elements.generator.json",
  plugins: [ssrMetadataGeneratorPlugin({ output: fileURLToPath(new URL("examples/manifest/ssr-manifest.json", import.meta.url)) })],
};
