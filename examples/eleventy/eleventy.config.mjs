import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";
import { eleventyTransform } from "@wc-toolkit/ssr/middleware";
import manifest from "@wc-toolkit/ssr-example-ui/custom-elements.json" with { type: "json" };

export default async function (eleventyConfig) {
  const components = await readFile("public/components.js", "utf8");
  const ssr = await createSsr({ components, manifest });

  eleventyConfig.ignores.add("README.md");
  eleventyConfig.addPassthroughCopy({ "public/components.js": "components.js" });
  eleventyConfig.addTransform("ssr", eleventyTransform(ssr));
}
