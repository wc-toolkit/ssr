import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type Bundler = "none" | "vite" | "webpack" | "esbuild";

export interface InitFile {
  /** Path relative to the project root. */
  path: string;
  content: string;
}

const COMPONENTS = `class MyCounter extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = \`<p>Count: \${this.getAttribute("start") ?? 0}</p>\`;
  }
}

customElements.define("my-counter", MyCounter);
`;

const SERVER = `import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";

const components = await readFile("dist/ssr-components.js", "utf8");
const ssr = await createSsr({ components });

const page = \`<!doctype html>
<html>
  <body>
    <my-counter start="3"></my-counter>
    <script src="/components.js"></script>
  </body>
</html>\`;

createServer((req, res) => {
  if (req.url === "/components.js") {
    res.setHeader("content-type", "text/javascript");
    res.end(components);
    return;
  }

  res.setHeader("content-type", "text/html; charset=utf-8");
  res.end(ssr.render(page));
}).listen(3000);
`;

const CONFIGS: Record<Exclude<Bundler, "none">, { path: string; content: string; build: string }> = {
  vite: {
    path: "vite.server.config.js",
    build: "vite build -c vite.server.config.js",
    content: `import { resolve } from "node:path";
import { defineConfig } from "vite";
import { wcSsrVitePlugin } from "@wc-toolkit/ssr/vite";

export default defineConfig({
  plugins: [wcSsrVitePlugin()],
  build: {
    outDir: "dist",
    lib: {
      entry: resolve(import.meta.dirname, "wc/components.js"),
      name: "components",
      formats: ["iife"],
      fileName: () => "ssr-components.js",
    },
  },
});
`,
  },
  webpack: {
    path: "webpack.server.config.mjs",
    build: "webpack --config webpack.server.config.mjs",
    content: `import { resolve } from "node:path";
import webpack from "webpack";
import { WcSsrWebpackPlugin } from "@wc-toolkit/ssr/webpack";

export default {
  mode: "production",
  target: "web",
  entry: resolve(import.meta.dirname, "wc/components.js"),
  output: {
    path: resolve(import.meta.dirname, "dist"),
    filename: "ssr-components.js",
    library: { type: "var", name: "components" },
  },
  optimization: { splitChunks: false, runtimeChunk: false },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }), new WcSsrWebpackPlugin()],
};
`,
  },
  esbuild: {
    path: "build-ssr.mjs",
    build: "node build-ssr.mjs",
    content: `import { build } from "esbuild";
import { wcSsrEsbuildPlugin } from "@wc-toolkit/ssr/build";

await build({
  entryPoints: ["wc/components.js"],
  bundle: true,
  format: "iife",
  outfile: "dist/ssr-components.js",
  plugins: [wcSsrEsbuildPlugin()],
});
`,
  },
};

/** The starter files for a project, and the scripts to add to its package.json. */
export function initFiles(bundler: Bundler): { files: InitFile[]; scripts: Record<string, string> } {
  const files: InitFile[] = [
    { path: "wc/components.js", content: COMPONENTS },
    { path: "server.mjs", content: SERVER },
  ];
  if (bundler === "none") {
    return { files, scripts: { "ssr:build": "wc-ssr build wc/components.js", "ssr:start": "node server.mjs" } };
  }
  const config = CONFIGS[bundler];
  files.push({ path: config.path, content: config.content });
  return { files, scripts: { "ssr:build": config.build, "ssr:start": "node server.mjs" } };
}

export interface InitResult {
  written: string[];
  skipped: string[];
  scripts: string[];
}

/**
 * Writes the starter files into `dir`. A file that already exists is skipped, unless `force` is set, so an
 * existing project is never overwritten by accident. Scripts are added to package.json when it exists, and
 * keys it already has are kept.
 */
export async function writeInit(dir: string, bundler: Bundler, force = false): Promise<InitResult> {
  const { files, scripts } = initFiles(bundler);
  const written: string[] = [];
  const skipped: string[] = [];
  for (const file of files) {
    const target = join(dir, file.path);
    if (existsSync(target) && !force) {
      skipped.push(file.path);
      continue;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.content);
    written.push(file.path);
  }

  const added: string[] = [];
  const packageJson = join(dir, "package.json");
  if (existsSync(packageJson)) {
    const pkg = JSON.parse(await readFile(packageJson, "utf8")) as { scripts?: Record<string, string> };
    pkg.scripts ??= {};
    for (const [name, command] of Object.entries(scripts)) {
      if (pkg.scripts[name] !== undefined) continue;
      pkg.scripts[name] = command;
      added.push(name);
    }
    if (added.length > 0) await writeFile(packageJson, `${JSON.stringify(pkg, null, 2)}\n`);
  }
  return { written, skipped, scripts: added };
}
