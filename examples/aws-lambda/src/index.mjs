import { readFile } from "node:fs/promises";
import { createSsr } from "@wc-toolkit/ssr";

const manifest = {
  modules: [
    {
      declarations: [
        { tagName: "my-counter", "x-ssr": {} },
        { tagName: "my-card", "x-ssr": {} },
      ],
    },
  ],
};

const ssrPromise = readFile(new URL("../dist/components.js", import.meta.url), "utf8").then((components) =>
  createSsr({ components, manifest }),
);

export async function handler() {
  const page =
    '<!doctype html><html><body><h1>Lambda</h1><my-counter start="5"></my-counter><my-card></my-card></body></html>';
  const ssr = await ssrPromise;
  const html = ssr.render(page, { state: { "my-card": { items: ["x", "y"] } } });
  return {
    statusCode: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    body: html,
  };
}
