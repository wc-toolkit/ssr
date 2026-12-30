#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { buildArtifact, buildServerComponents } from "./build.js";
import { join } from "node:path";
import { runDoctor, type Finding } from "./doctor.js";
import { writeInit, type Bundler } from "./init.js";

const USAGE = `Usage:
  wc-ssr init [--bundler none|vite|webpack|esbuild] [--force]
  wc-ssr build <entry> [--out-dir dist] [--manifest ssr-manifest.json] [--lit]
  wc-ssr artifact <bundle> [--out-dir dist] [--manifest ssr-manifest.json]
  wc-ssr doctor [--manifest ssr-manifest.json] [--components dist/ssr-components.js] [--html page.html]

build      Bundles the components for the server and writes ssr-components.js and ssr-components.wcssr.
           Uses the manifest in the working directory when there is one. Lit is detected from the manifest.
artifact   Compiles a server bundle that another build tool already wrote (an IIFE, such as Vite library mode
           with the iife format) into ssr-components.wcssr, then runs the doctor on it.
init       Writes a starter component, a starter server, and the build config for the bundler you use (none uses
           wc-ssr build). Existing files are kept unless --force is given. Scripts are added to package.json.
doctor     Checks the manifest, the server bundle, and optionally a page, and reports problems.
           Exits 1 when it finds an error.`;

const MARKS: Record<Finding["level"], string> = { ok: "✓", info: "·", warn: "!", error: "✗" };

function report(findings: Finding[]): number {
  for (const finding of findings) console.log(`${MARKS[finding.level]} ${finding.message}`);
  return findings.some((finding) => finding.level === "error") ? 1 : 0;
}

function bundlerPackages(bundler: Bundler): string[] {
  return { none: ["esbuild"], esbuild: ["esbuild"], vite: ["vite"], webpack: ["webpack", "webpack-cli"] }[bundler];
}

async function manifestUses(path: string, framework: string): Promise<boolean> {
  const manifest = JSON.parse(await readFile(path, "utf8")) as Record<string, { framework?: string }>;
  return Object.values(manifest).some((entry) => entry.framework === framework);
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      "out-dir": { type: "string", default: "dist" },
      bundler: { type: "string", default: "none" },
      force: { type: "boolean", default: false },
      manifest: { type: "string", default: "ssr-manifest.json" },
      components: { type: "string" },
      html: { type: "string" },
      lit: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, entry] = positionals;
  if (values.help || command === undefined) {
    console.log(USAGE);
    return values.help ? 0 : 1;
  }

  if (command === "init") {
    const bundlers = ["none", "vite", "webpack", "esbuild"];
    if (!bundlers.includes(values.bundler)) {
      console.error(`wc-ssr: --bundler must be one of ${bundlers.join(", ")}.`);
      return 1;
    }
    const result = await writeInit(process.cwd(), values.bundler as Bundler, values.force);
    for (const path of result.written) console.log(`wrote ${path}`);
    for (const path of result.skipped) console.log(`kept ${path} (exists; use --force to overwrite)`);
    if (result.scripts.length > 0) console.log(`added scripts to package.json: ${result.scripts.join(", ")}`);
    console.log(`\nNext: npm install @wc-toolkit/ssr ${bundlerPackages(values.bundler as Bundler).join(" ")}`);
    console.log(`      npm run ssr:build && npm run ssr:start`);
    return 0;
  }

  if (command === "doctor") {
    const components = values.components ?? `${values["out-dir"]}/ssr-components.js`;
    return report(await runDoctor({ manifest: values.manifest, components, html: values.html }));
  }

  if (command === "artifact") {
    if (entry === undefined) {
      console.error(`wc-ssr: artifact needs a bundle.\n\n${USAGE}`);
      return 1;
    }
    const artifact = join(values["out-dir"], "ssr-components.wcssr");
    const bytes = await buildArtifact({ input: entry, output: artifact });
    console.log(`wrote ${artifact} (${bytes} bytes)`);
    if (!existsSync(values.manifest)) return 0;
    return report(await runDoctor({ manifest: values.manifest, components: entry }));
  }

  if (command !== "build" || entry === undefined) {
    console.error(`wc-ssr: unknown command or missing entry.\n\n${USAGE}`);
    return 1;
  }
  const hasManifest = existsSync(values.manifest);
  const lit = values.lit || (hasManifest && (await manifestUses(values.manifest, "lit")));
  const result = await buildServerComponents({ entry, outDir: values["out-dir"], lit, manifest: values.manifest });
  console.log(`wrote ${result.bundle}`);
  console.log(`wrote ${result.artifact} (${result.artifactBytes} bytes)${lit ? ", Lit server alias on" : ""}`);
  if (result.stubbed.length > 0) console.log(`stubbed browser globals the tier doesn't provide: ${result.stubbed.join(", ")}`);
  for (const name of result.uncovered) console.log(`! ${name} is used but has no stub, so code that reaches it throws during the render`);
  if (!hasManifest) return 0;
  return report(await runDoctor({ manifest: values.manifest, components: result.bundle }));
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`wc-ssr: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
