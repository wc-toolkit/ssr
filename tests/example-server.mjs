import { spawn } from "node:child_process";

export async function startExampleServer({ cwd, command, args, port }) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: "ignore",
    detached: true,
  });
  const url = `http://127.0.0.1:${port}/`;
  for (let attempt = 0; attempt < 300; attempt++) {
    try {
      await fetch(url);
      return {
        url,
        stop() {
          try {
            process.kill(-child.pid, "SIGTERM");
          } catch {
            // already exited
          }
        },
      };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  process.kill(-child.pid, "SIGTERM");
  throw new Error(`${command} ${args.join(" ")} did not start in ${cwd}`);
}

export const expectedCounter =
  /<acme-counter start="3"><template shadowrootmode="open"><p>count: 3<\/p><\/template><\/acme-counter>/;
export const expectedScript = /<script src="\/components\.js"><\/script>/;
