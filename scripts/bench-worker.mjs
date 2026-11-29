import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const workerDir = fileURLToPath(new URL("../examples/worker/", import.meta.url));
const port = 8900 + Math.floor(Math.random() * 90);
const wrangler = spawn(`${workerDir}node_modules/.bin/wrangler`, ["dev", "--local", "--port", String(port)], {
  cwd: workerDir,
  env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  stdio: "ignore",
  detached: true,
});

const url = `http://127.0.0.1:${port}/`;
const now = () => performance.now();
try {
  let ready = false;
  for (let attempt = 0; attempt < 300 && !ready; attempt++) {
    try {
      await fetch(url);
      ready = true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!ready) throw new Error("wrangler dev did not start");

  const warmup = [];
  for (let i = 0; i < 20; i++) {
    const t = now();
    await (await fetch(url)).text();
    warmup.push(now() - t);
  }

  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = now();
    await (await fetch(url)).text();
    times.push(now() - t);
  }
  times.sort((a, b) => a - b);
  const p = (q) => times[Math.min(times.length - 1, Math.floor((times.length - 1) * q))];
  const line = `| workerd (local, wrangler dev), page with 1 vanilla element and 1 card | ${p(0.5).toFixed(2)} | ${p(0.95).toFixed(2)} | ${Math.round(1000 / p(0.5))} |`;
  console.log("| Runtime | median request (ms) | p95 request (ms) | requests/s (serial) |");
  console.log("| --- | ---: | ---: | ---: |");
  console.log(line);
  console.log(`warm-up requests (first 20 median): ${warmup.sort((a, b) => a - b)[10].toFixed(2)} ms`);
} finally {
  try {
    if (wrangler.pid) process.kill(-wrangler.pid, "SIGTERM");
  } catch {
    // already exited
  }
}
