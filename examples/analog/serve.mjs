import { serve } from 'srvx';

const { default: app } = await import('./dist/server/main.js');
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) });
