import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSsr } from "../../packages/ssr/dist/index.js";

// Deliberately NOT a public renderer. The caller knows the complete set of tags
// on this route, and supplies a separately built component bundle for each tier.
// The current engine accepts one bundle and picks its tier from all declarations
// in the manifest, including declarations absent from the page.
const wasm = readFileSync(new URL("../../packages/ssr/dist/ssr_wasm.wasm", import.meta.url));
const vanilla = readFileSync(new URL("../../examples/components.js", import.meta.url), "utf8");
const lit = readFileSync(new URL("../../examples/lit/dist/counter.js", import.meta.url), "utf8");
const declarations = [
  { tagName: "my-counter", "x-ssr": { domComplexity: "minimal", dependencies: [] } },
  { tagName: "lit-counter", "x-ssr": { domComplexity: "full", dependencies: [] } },
];
const manifest = (entries) => Object.fromEntries(entries.map((entry) => [entry.tagName, entry["x-ssr"]]));
const byTag = new Map(declarations.map((entry) => [entry.tagName, entry]));

function closure(initialTags) {
  const tags = new Set();
  const pending = [...initialTags];
  while (pending.length) {
    const tag = pending.pop();
    if (tags.has(tag)) continue;
    const entry = byTag.get(tag);
    // Unknown tags cannot be safely assumed to be minimal or absent.
    if (!entry) throw new Error(`Unknown custom element <${tag}>: cannot select a tier`);
    tags.add(tag);
    pending.push(...entry["x-ssr"].dependencies);
  }
  return [...tags];
}

const times = async (renderer, html, count = 80) => {
  for (let i = 0; i < 10; i++) renderer.render(html);
  const samples = [];
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    renderer.render(html);
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    median: samples[Math.floor(samples.length / 2)].toFixed(2),
    p95: samples[Math.floor(samples.length * 0.95)].toFixed(2),
  };
};

const vanillaPage = '<my-counter start="3"></my-counter>';
const litPage = '<lit-counter start="3"></lit-counter>';
const selected = closure(["my-counter"]);
assert.deepEqual(selected, ["my-counter"]);
assert.deepEqual(closure(["lit-counter"]), ["lit-counter"]);
assert.throws(() => closure(["unknown-widget"]), /Unknown custom element/);

// The current all-declarations manifest selects the full shim even when the
// page has only <my-counter>. Keeping the same vanilla bundle isolates the
// cost of that choice from the cost of evaluating the Lit bundle.
const all = await createSsr({ wasm, manifest: manifest(declarations), components: vanilla });
const onlyVanilla = await createSsr({
  wasm,
  manifest: manifest(selected.map((tag) => byTag.get(tag))),
  components: vanilla,
});
assert.equal(onlyVanilla.render(vanillaPage), all.render(vanillaPage));

// A Lit page still needs the full tier; do not claim any improvement for it.
const onlyLit = await createSsr({
  wasm,
  manifest: manifest(closure(["lit-counter"]).map((tag) => byTag.get(tag))),
  components: lit,
});
assert.match(onlyLit.render(litPage), /shadowrootmode="open"/);

console.log("Experimental: explicit known route tags + separate bundles (not automatic detection)");
console.log("Vanilla page with all declarations/full tier:", await times(all, vanillaPage));
console.log("Vanilla page with selected declarations/minimal tier:", await times(onlyVanilla, vanillaPage));
console.log("Lit page/full tier:", await times(onlyLit, litPage));
