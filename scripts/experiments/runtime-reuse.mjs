// Experiment for docs/performance-plan.md section 3: can one initialized runtime serve
// several renders? It models the shim's JS heap in a Node vm context, which holds the same
// global state a QuickJS context would. The shipped engine still builds a fresh runtime per
// render; this script only decides whether a reused runtime could be made safe.
//
//   node scripts/experiments/runtime-reuse.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";

const shim = (name) => readFileSync(new URL(`../../packages/wc-ssr/shim/dist/${name}`, import.meta.url), "utf8");
const bundles = {
  // Module-level state survives across renders (counts renders in the same heap).
  leaky: `let renders = 0;
    customElements.define("leaky-el", class extends HTMLElement {
      connectedCallback() { renders++; this.attachShadow({ mode: "open" }).innerHTML = "<p>" + renders + "</p>"; }
    });`,
  // A failed render leaves module state changed for the next request.
  flaky: `let poisoned = false;
    customElements.define("flaky-el", class extends HTMLElement {
      connectedCallback() {
        if (poisoned) { this.attachShadow({ mode: "open" }).innerHTML = "<p>poisoned</p>"; return; }
        poisoned = true;
        throw new Error("first render fails");
      }
    });`,
};

function fresh(shimName, bundle) {
  const context = vm.createContext({ console, Buffer, TextEncoder, TextDecoder, URL, queueMicrotask });
  vm.runInContext(shim(shimName), context);
  vm.runInContext(bundle, context);
  return context;
}

// Renders one element the way the engine does: start, drain, finish.
function renderOnce(context, tag) {
  const start = vm.runInContext("__wcSsr.start", context);
  const finish = vm.runInContext("__wcSsr.finish", context);
  try {
    const id = start(tag, "{}", "{}", JSON.stringify({ ancestors: [], elements: [], scope: [] }), "");
    return { ok: true, html: finish(id) };
  } catch (err) {
    return { ok: false, error: String(err.message ?? err) };
  }
}

const results = {};

{
  const reused = fresh("shim.js", bundles.leaky);
  const first = renderOnce(reused, "leaky-el");
  const second = renderOnce(reused, "leaky-el");
  const isolated = renderOnce(fresh("shim.js", bundles.leaky), "leaky-el");
  results.moduleStateLeak = {
    reusedFirst: first.html,
    reusedSecond: second.html,
    freshSecond: isolated.html,
    leaks: second.html !== isolated.html,
  };
}

{
  const reused = fresh("shim.js", bundles.flaky);
  const failed = renderOnce(reused, "flaky-el");
  const next = renderOnce(reused, "flaky-el");
  const isolated = renderOnce(fresh("shim.js", bundles.flaky), "flaky-el");
  results.failureRecovery = {
    firstRender: failed.ok ? failed.html : `error: ${failed.error}`,
    nextRenderReused: next.ok ? next.html : `error: ${next.error}`,
    nextRenderFresh: isolated.ok ? isolated.html : `error: ${isolated.error}`,
    leaks: (next.ok ? next.html : next.error) !== (isolated.ok ? isolated.html : isolated.error),
  };
}

{
  // Growth: a start whose render never reaches finish (for example, an exception after
  // start) keeps its element in the shim's pending map and, in the full tier, in document.body.
  const context = fresh("full.js", bundles.leaky);
  const body = () => vm.runInContext("document.body.childNodes.length", context);
  const start = vm.runInContext("__wcSsr.start", context);
  const before = body();
  for (let i = 0; i < 200; i++)
    start("leaky-el", "{}", "{}", JSON.stringify({ ancestors: [], elements: [], scope: [] }), "");
  results.unfinishedStartGrowth = {
    bodyChildrenBefore: before,
    bodyChildrenAfter200Starts: body(),
  };
}

console.log(JSON.stringify(results, null, 2));
