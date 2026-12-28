import { build } from "vite";

// Runs Vite's build function directly, so the example does not depend on a `vite` binary on the PATH.
await build({ configFile: "vite.server.config.js" });
