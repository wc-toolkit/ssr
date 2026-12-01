import { Config } from "@stencil/core";

export const config: Config = {
  namespace: "stencil-counter-example",
  outputTargets: [
    {
      type: "dist-custom-elements",
      dir: "dist",
      customElementsExportBehavior: "single-export-module",
    },
    {
      type: "dist-hydrate-script",
      dir: "hydrate",
    },
  ],
  testing: {},
};
