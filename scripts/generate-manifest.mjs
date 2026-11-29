import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateCem } from "@wc-toolkit/cem-generator";
import config from "../cem-generator.config.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const { outdir, outfile, ...options } = config;
const output = resolve(root, outdir, outfile);

const manifest = generateCem(options);

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`);
