import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createSsr } from '@wc-toolkit/wc-ssr';
import manifest from '@wc-toolkit/wc-ssr-example-ui/custom-elements.json';

export const components = readFile(join(process.cwd(), 'public/components.js'), 'utf8');

export const ssrPromise = (async () => {
  const wasm = await readFile(join(process.cwd(), 'node_modules/@wc-toolkit/wc-ssr/dist/wc_ssr_wasm.wasm'));
  return createSsr({ wasm, components: await components, manifest });
})();
