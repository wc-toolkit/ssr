import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from 'srvx';

const clientDir = fileURLToPath(new URL('./dist/client', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
const { default: app } = await import('./dist/server/main.js');

serve({
  port: Number(process.env.PORT ?? 3000),
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/') {
      const file = join(clientDir, pathname);
      try {
        const body = await readFile(file);
        return new Response(body, { headers: { 'content-type': types[extname(file)] ?? 'application/octet-stream' } });
      } catch {
        // Not a client file: let Analog render the route.
      }
    }
    return app.fetch(request);
  },
});
