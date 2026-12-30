import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Runs the code blocks of the README's Quick start, in order, in a scratch project. If the docs drift from the
// commands, this fails.
const repo = fileURLToPath(new URL("..", import.meta.url));
const readme = readFileSync(join(repo, "README.md"), "utf8");
const start = readme.indexOf("### 1. Install");
const end = readme.indexOf("\n## ", start);
const section = readme.slice(start, end === -1 ? undefined : end);
const blocks = [...section.matchAll(/```(\w+)\n([\s\S]*?)```/g)].map((match) => ({ lang: match[1], code: match[2] }));

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const waitFor = async (url, attempts = 50) => {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetch(url);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`no response from ${url}`);
};

test("the Quick start's commands and files produce the page it promises", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wc-ssr-quickstart-"));
  mkdirSync(join(dir, "node_modules/@wc-toolkit"), { recursive: true });
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  symlinkSync(join(repo, "packages/ssr"), join(dir, "node_modules/@wc-toolkit/ssr"));
  symlinkSync(join(repo, "node_modules/esbuild"), join(dir, "node_modules/esbuild"));
  const bin = join(dir, "node_modules/.bin/wc-ssr");
  writeFileSync(bin, `#!/bin/sh\nexec node ${join(repo, "packages/ssr/dist/cli.js")} "$@"\n`);
  chmodSync(bin, 0o755);
  const env = { ...process.env, PATH: `${join(dir, "node_modules/.bin")}:${process.env.PATH}` };

  const port = await freePort();
  let server;
  try {
    for (const block of blocks) {
      if (block.lang === "js") {
        const [, path] = /^\/\/ (\S+)/.exec(block.code) ?? [];
        assert.ok(path, "every js block in the Quick start names its file on the first line");
        mkdirSync(join(dir, path, ".."), { recursive: true });
        writeFileSync(join(dir, path), block.code.replace("listen(3000)", `listen(${port})`));
      } else if (block.lang === "sh") {
        for (const command of block.code.split("\n").map((line) => line.trim()).filter(Boolean)) {
          if (command.startsWith("npm install")) continue;
          if (command.startsWith("node ")) {
            // Start node directly. Through sh, killing the wrapper can leave the server running with its output
            // pipe open, and node --test then waits forever.
            server = spawn(process.execPath, command.slice("node ".length).split(" "), { cwd: dir, env, stdio: "ignore" });
          } else {
            execFileSync("sh", ["-c", command], { cwd: dir, env, stdio: "pipe" });
          }
        }
      }
    }

    assert.ok(existsSync(join(dir, "dist/ssr-components.js")), "the build writes dist/ssr-components.js");
    assert.ok(existsSync(join(dir, "dist/ssr-components.wcssr")), "the build writes dist/ssr-components.wcssr");

    const response = await waitFor(`http://localhost:${port}/`);
    const html = await response.text();
    assert.match(html, /<my-counter start="3"><template shadowrootmode="open"><p>Count: 3<\/p><\/template><\/my-counter>/);
  } finally {
    server?.kill();
  }
});
