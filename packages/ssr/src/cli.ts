#!/usr/bin/env node
import { parseArgs } from "node:util";
import { buildServerComponents } from "./build.js";

const USAGE = `Usage: wc-ssr build <entry> [--out-dir dist] [--lit]

  <entry>        The component entry file, which calls customElements.define.
  --out-dir      Where to write ssr-components.js and ssr-components.wcssr. Default: dist.
  --lit          Alias Lit's isServer flag to true for the server bundle.

Needs esbuild installed in the project.`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      "out-dir": { type: "string", default: "dist" },
      lit: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, entry] = positionals;
  if (values.help || command === undefined) {
    console.log(USAGE);
    return values.help ? 0 : 1;
  }
  if (command !== "build" || entry === undefined) {
    console.error(`wc-ssr: unknown command or missing entry.\n\n${USAGE}`);
    return 1;
  }
  const result = await buildServerComponents({ entry, outDir: values["out-dir"], lit: values.lit });
  console.log(`wrote ${result.bundle}`);
  console.log(`wrote ${result.artifact} (${result.artifactBytes} bytes)`);
  return 0;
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
