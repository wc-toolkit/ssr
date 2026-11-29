import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    printWidth: 120,
  },
  lint: {
    ignorePatterns: ["packages/cem-ssr-metadata/tests/fixtures/**", "examples/stencil/**"],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: false },
  },
});
