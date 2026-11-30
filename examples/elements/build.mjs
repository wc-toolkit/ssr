import { mkdir, readFile } from "node:fs/promises";
import { build } from "esbuild";
import { compile } from "svelte/compiler";
import { transformAsync } from "@babel/core";
import babelPresetSolid from "babel-preset-solid";

const svelteCompiler = {
  name: "svelte-custom-element",
  setup(build) {
    build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
      const source = await readFile(path, "utf8");
      const { js } = compile(source, { filename: path, generate: "client", customElement: true });
      return { contents: js.code, loader: "js" };
    });
  },
};

const solidCompiler = {
  name: "solid-jsx",
  setup(build) {
    build.onLoad({ filter: /solid\/.*\.jsx$/ }, async ({ path }) => {
      const source = await readFile(path, "utf8");
      const result = await transformAsync(source, {
        filename: path,
        presets: [[babelPresetSolid, { generate: "dom", hydratable: false }]],
        babelrc: false,
        configFile: false,
      });
      return { contents: result.code, loader: "js" };
    });
  },
};

const common = { bundle: true, format: "iife", target: "es2020", logLevel: "warning" };

await mkdir("dist", { recursive: true });

await build({ ...common, entryPoints: ["preact/counter.jsx"], outfile: "dist/preact.js", jsx: "automatic", jsxImportSource: "preact" });
await build({ ...common, entryPoints: ["svelte/counter.svelte"], outfile: "dist/svelte.js", plugins: [svelteCompiler] });
await build({
  ...common,
  entryPoints: ["angular/counter.ts"],
  outfile: "dist/angular.js",
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
});
await build({ ...common, entryPoints: ["solid/counter.jsx"], outfile: "dist/solid.js", plugins: [solidCompiler] });
await build({ ...common, entryPoints: ["vue/counter.js"], outfile: "dist/vue.js" });
