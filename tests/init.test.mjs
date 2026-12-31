import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { writeInit } from "../packages/ssr/dist/init.js";

const execFileAsync = promisify(execFile);
const repo = fileURLToPath(new URL("..", import.meta.url));
const cli = join(repo, "packages/ssr/dist/cli.js");

const scratch = (prefix) => mkdtempSync(join(tmpdir(), prefix));
const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

test("init with no bundler writes a starter that builds and renders with the README's commands", async () => {
  const dir = scratch("wc-ssr-init-");
  mkdirSync(join(dir, "node_modules/@wc-toolkit"), { recursive: true });
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  symlinkSync(join(repo, "packages/ssr"), join(dir, "node_modules/@wc-toolkit/ssr"));
  symlinkSync(join(repo, "node_modules/esbuild"), join(dir, "node_modules/esbuild"));
  const bin = join(dir, "node_modules/.bin/wc-ssr");
  writeFileSync(bin, `#!/bin/sh\nexec node ${cli} "$@"\n`);
  chmodSync(bin, 0o755);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "app", scripts: { test: "echo keep" } }, null, 2));
  const env = { ...process.env, PATH: `${join(dir, "node_modules/.bin")}:${process.env.PATH}` };

  const { stdout } = await execFileAsync(process.execPath, [cli, "init"], { cwd: dir, env });
  assert.match(stdout, /npm install @wc-toolkit\/ssr/);
  assert.match(stdout, /npm install --save-dev esbuild/);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  assert.equal(pkg.scripts.test, "echo keep", "existing scripts are kept");
  assert.equal(pkg.scripts["ssr:build"], "wc-ssr build wc/components.js");

  execFileSync("sh", ["-c", "wc-ssr build wc/components.js"], { cwd: dir, env });
  assert.ok(existsSync(join(dir, "dist/ssr-components.wcssr")));

  const port = await freePort();
  const serverFile = readFileSync(join(dir, "server.mjs"), "utf8").replace("listen(3000)", `listen(${port})`);
  writeFileSync(join(dir, "server.mjs"), serverFile);
  const { spawn } = await import("node:child_process");
  const server = spawn(process.execPath, ["server.mjs"], { cwd: dir, env });
  try {
    let html;
    for (let i = 0; i < 50 && html === undefined; i++) {
      try {
        html = await (await fetch(`http://localhost:${port}/`)).text();
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.match(html, /<my-counter start="3"><template shadowrootmode="open"><p>Count: 3<\/p><\/template><\/my-counter>/);
  } finally {
    server.kill();
  }
});

test("init does not overwrite an existing file unless --force is given", async () => {
  const dir = scratch("wc-ssr-init-keep-");
  writeFileSync(join(dir, "server.mjs"), "// mine\n");
  const first = await writeInit(dir, "none");
  assert.deepEqual(first.skipped, ["server.mjs"]);
  assert.equal(readFileSync(join(dir, "server.mjs"), "utf8"), "// mine\n");
  const forced = await writeInit(dir, "none", true);
  assert.ok(forced.written.includes("server.mjs"));
  assert.match(readFileSync(join(dir, "server.mjs"), "utf8"), /createSsr/);
});

test("init for each bundler writes that bundler's build config and its script", async () => {
  const cases = {
    vite: ["vite.server.config.js", /wcSsrVitePlugin/, "vite build -c vite.server.config.js"],
    webpack: ["webpack.server.config.mjs", /WcSsrWebpackPlugin/, "webpack --config webpack.server.config.mjs"],
    esbuild: ["build-ssr.mjs", /wcSsrEsbuildPlugin/, "node build-ssr.mjs"],
  };
  for (const [bundler, [file, plugin, script]] of Object.entries(cases)) {
    const dir = scratch(`wc-ssr-init-${bundler}-`);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "app" }));
    const result = await writeInit(dir, bundler);
    assert.ok(result.written.includes(file), `${bundler} writes ${file}`);
    assert.match(readFileSync(join(dir, file), "utf8"), plugin);
    assert.equal(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).scripts["ssr:build"], script);
  }
});

test("init prints install and run commands for the package manager already in use", async () => {
  const cases = [
    { packageManager: "pnpm@12.0.0", command: "pnpm", devFlag: "-D" },
    { lockfile: "yarn.lock", command: "yarn", devFlag: "-D" },
    { lockfile: "bun.lock", command: "bun", devFlag: "-d" },
  ];

  for (const { packageManager, lockfile, command, devFlag } of cases) {
    const dir = scratch(`wc-ssr-init-${command}-`);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "app", ...(packageManager && { packageManager }) }));
    if (lockfile) writeFileSync(join(dir, lockfile), "");

    const { stdout } = await execFileAsync(process.execPath, [cli, "init"], { cwd: dir });
    assert.match(stdout, new RegExp(`Next: ${command} add @wc-toolkit/ssr`));
    assert.match(stdout, new RegExp(`${command} add ${devFlag} esbuild`));
    assert.match(stdout, new RegExp(`${command} run ssr:build && ${command} run ssr:start`));
  }
});

test("the init command rejects an unknown bundler", async () => {
  await assert.rejects(execFileAsync(process.execPath, [cli, "init", "--bundler", "rollup"], { cwd: scratch("wc-ssr-init-bad-") }), (error) => error.code === 1);
});
