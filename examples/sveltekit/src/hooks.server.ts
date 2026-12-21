import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Handle } from '@sveltejs/kit';
import { createSsr } from '@wc-toolkit/ssr';
import { sveltekitHandle } from '@wc-toolkit/ssr/middleware';
import manifest from '@wc-toolkit/ssr-example-ui/custom-elements.json';

const wcHandle = (async () => {
	const wasm = await readFile(join(process.cwd(), 'node_modules/@wc-toolkit/ssr/dist/ssr_wasm.wasm'));
	const components = await readFile(join(process.cwd(), 'static/components.js'), 'utf8');
	return sveltekitHandle(await createSsr({ wasm, components, manifest }));
})();

export const handle: Handle = async (input) => (await wcHandle)(input);
