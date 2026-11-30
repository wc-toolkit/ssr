import { createAnalogRequestHandler } from '@analogjs/router/server';
import { renderResponse } from '@wc-toolkit/wc-ssr/middleware';
import { components, ssrPromise } from '../../lib/ssr';

const handleAnalogRequest = createAnalogRequestHandler();

export default {
  async fetch(request: Request) {
    if (new URL(request.url).pathname === '/components.js') {
      return new Response(await components, { headers: { 'content-type': 'text/javascript' } });
    }

    const response =
      (await handleAnalogRequest(request)) ?? new Response('Not Found', { status: 404 });
    return renderResponse(await ssrPromise, response);
  },
};
