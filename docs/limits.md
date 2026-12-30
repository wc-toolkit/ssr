# Limits

What the server renderer can't do, and where the full list of known gaps lives.

- **No event listeners or timers on the server.** Listeners never fire, `dispatchEvent` is a no-op, and `setTimeout` and `setInterval` accept calls but never run. Fetch data before the render and pass it in `state`.
- **No `@consume` context.**
- **Dependency nesting depth is limited to 15.** Self-rendering components recurse until the stack overflows.
- **`Intl` covers only `NumberFormat`.** Date and time formatting are not available yet.
- **Full-tier `<style>` elements have an empty `sheet`.** Components that read parsed CSS rules on the server see none.
- **Tested runtimes:** Node 24, Bun 1.3, Deno 2.9, and Cloudflare Workers (`workerd`). Other hosts haven't been run.
- **Vercel Edge** is checked with a local bundle and handler run, not a deployed function. The AWS Lambda handler is checked by calling it in Node, not by deploying.

Details are in [docs/engine.md](engine.md).

