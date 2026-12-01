import { compileServerArtifact } from "@microsoft/fast-build/server.js";
import { loadNativeHost } from "@microsoft/fast-build/native-host.mjs";
import { measure } from "./measure.mjs";

// fast-build renders declarative templates, not component classes. The entry and the
// template are compiled once, ahead of time; each render only applies the state.
const templates = { "fast-counter": "<p>count: {{start}}</p>" };
const ONE = "<fast-counter></fast-counter>";
const Program = loadNativeHost();
const options = { maxOutputBytes: 8 * 1024 * 1024, maxSteps: 1_000_000 };
const state = Buffer.from('{"start":3}', "utf8");

const programFor = (entry) =>
  new Program(Buffer.from(compileServerArtifact(entry, templates)), options);
const oneProgram = programFor(ONE);
const pageProgram = programFor(`<main>${ONE.repeat(50)}</main>`);
const one = () => oneProgram.renderEntryJson(state).toString("utf8");
const page = () => pageProgram.renderEntryJson(state).toString("utf8");

if (!one().includes("count: <!--fe:b-->3") || !page().includes("<fast-counter>")) {
  throw new Error("unexpected fast-build output");
}

const results = [
  { framework: "FAST Build (@microsoft/fast-build)", ...(await measure("1 element", 300, async () => one())) },
  { framework: "FAST Build (@microsoft/fast-build)", ...(await measure("50 elements", 40, async () => page())) },
];
console.log(JSON.stringify(results));
