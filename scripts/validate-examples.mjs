// Starts each runnable example and loads it in headless Chrome.
// Reports server rendering, browser errors, and the acme-counter shadow root after hydration.
// Run after `pnpm build`. Needs Chrome (CHROME_PATH overrides the default).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import puppeteer from "puppeteer-core";
import { startExampleServer } from "../tests/example-server.mjs";

const root = fileURLToPath(new URL("../examples/", import.meta.url));
const chromePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const basePort = 5100;

const apps = [
  { name: "astro-app", dir: "astro-app", built: "dist/server/entry.mjs", command: process.execPath, args: ["dist/server/entry.mjs"] },
  { name: "eleventy", dir: "eleventy", staticDir: "_site" },
  { name: "nuxt", dir: "nuxt", built: ".output/server/index.mjs", command: process.execPath, args: [".output/server/index.mjs"] },
  { name: "react-router", dir: "react-router", built: "build/server/index.js", command: "node_modules/.bin/react-router-serve", args: ["./build/server/index.js"] },
  { name: "tanstack-start", dir: "tanstack-start", built: ".output/server/index.mjs", command: process.execPath, args: [".output/server/index.mjs"] },
  { name: "solid-start", dir: "solid-start", built: ".output/server/index.mjs", command: process.execPath, args: [".output/server/index.mjs"] },
  { name: "sveltekit", dir: "sveltekit", built: "build/index.js", command: process.execPath, args: ["build"] },
  { name: "nextjs", dir: "nextjs", built: ".next/BUILD_ID", command: "node_modules/.bin/next", args: ["start"] },
  { name: "analog", dir: "analog", built: "dist/server/main.js", command: process.execPath, args: ["serve.mjs"] },
];

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ico": "image/x-icon" };

function serveStatic(dir, port) {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    const file = join(dir, path.endsWith("/") ? `${path}index.html` : path);
    try {
      res.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
      res.end(await readFile(file));
    } catch {
      res.statusCode = 404;
      res.end("not found");
    }
  });
  return new Promise((resolve) =>
    server.listen(port, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${port}/`, stop: () => server.close() })),
  );
}

async function startApp(app, port) {
  const dir = join(root, app.dir);
  if (app.staticDir) {
    if (!existsSync(join(dir, app.staticDir, "index.html"))) throw new Error(`${app.name} is not built; run pnpm build:${app.name}`);
    return serveStatic(join(dir, app.staticDir), port);
  }
  if (!existsSync(join(dir, app.built))) throw new Error(`${app.name} is not built; run pnpm build:${app.name}`);
  const command = app.command.startsWith("node_modules") ? join(dir, app.command) : app.command;
  return startExampleServer({ cwd: dir, command, args: app.args, port });
}

async function checkPage(browser, url) {
  const page = await browser.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().endsWith("/favicon.ico")) problems.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) problems.push(`console: ${message.text()}`);
  });
  await page.goto(url, { waitUntil: "networkidle0" });
  const state = await page.evaluate(() => {
    const counters = [...document.querySelectorAll("acme-counter, astro-counter")];
    return counters.map((el) => ({
      tag: el.localName,
      shadowRoots: el.shadowRoot ? 1 : 0,
      text: el.shadowRoot?.textContent?.trim() ?? null,
      paragraphs: el.shadowRoot ? el.shadowRoot.querySelectorAll("p").length : 0,
    }));
  });
  await page.close();
  return { problems, state };
}

const browser = await puppeteer.launch({ executablePath: chromePath, headless: true });
const results = [];
let port = basePort;
for (const app of apps) {
  const row = { name: app.name, status: "ok", notes: [] };
  let server;
  try {
    server = await startApp(app, port++);
    const serverHtml = await (await fetch(server.url)).text();
    if (!/<template shadowrootmode="open">/.test(serverHtml)) row.notes.push("server HTML has no declarative shadow root");
    const { problems, state } = await checkPage(browser, server.url);
    const counter = state.find((s) => s.tag === "acme-counter" || s.tag === "astro-counter");
    if (!counter || counter.shadowRoots !== 1) row.notes.push("no shadow root on the counter");
    else if (!/count: 3/.test(counter.text ?? "")) row.notes.push(`counter text is "${counter.text}"`);
    else if (counter.paragraphs !== 1) row.notes.push(`counter has ${counter.paragraphs} <p> elements after hydration, expected 1`);
    if (problems.length) row.notes.push(...problems.map((p) => p.slice(0, 160)));
    if (row.notes.length) row.status = "FAIL";
  } catch (error) {
    row.status = "FAIL";
    row.notes.push(error.message.split("\n")[0].slice(0, 200));
  } finally {
    server?.stop();
  }
  results.push(row);
}

await browser.close();

for (const row of results) {
  console.log(`${row.status.padEnd(5)} ${row.name}${row.notes.length ? "\n      " + row.notes.join("\n      ") : ""}`);
}
const failed = results.filter((r) => r.status !== "ok").length;
console.log(`\n${results.length - failed}/${results.length} examples ok`);
process.exitCode = failed ? 1 : 0;
