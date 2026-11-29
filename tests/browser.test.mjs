import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const chromePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const hasChrome = existsSync(chromePath);
const fixture = (name) => fileURLToPath(new URL(`../tmp/${name}`, import.meta.url));
const skip = hasChrome ? false : `Chrome not found at ${chromePath}; set CHROME_PATH`;

let browser;

const shadows = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("section > *")].map((el) => [
        el.localName,
        el.shadowRoot ? el.shadowRoot.innerHTML : null,
      ]),
    ),
  );

before(async () => {
  if (skip) return;
  execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/browser-fixture.mjs", import.meta.url))], {
    stdio: "ignore",
  });
  browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ["--allow-file-access-from-files"],
  });
});

after(async () => {
  await browser?.close();
});

test("engine output parses as Declarative Shadow DOM in Chrome for every framework", { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(`file://${fixture("dsd-ssr-only.html")}`);
  const hosts = await shadows(page);
  assert.match(hosts["lit-counter"], /^<!----><p>count: <!--\?lit\$\d+\$-->3<\/p><style>[\s\S]*<\/style>$/);
  assert.equal((hosts["lit-counter"].match(/<style>/g) ?? []).length, 1);
  delete hosts["lit-counter"];
  assert.deepEqual(hosts, {
    "my-counter": "<p>count: 3</p>",
    "my-badge": '<style>.badge { color: red; }</style><span class="badge">new</span>',
    "my-card": '<style>.card { border: 1px solid #ccc; }</style><ul class="card"><li>a</li><li>b</li></ul>',
    "fast-counter": "<!----><p>count: 3<!----></p>",
    "stencil-counter": "<p>count: 3</p>",
    "c-counter": "<p>count: 3</p>",
  });
  await page.close();
});

test(
  "client bundles keep, duplicate, or replace server markup per framework (characterization)",
  { skip },
  async () => {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`file://${fixture("dsd-hydrate.html")}`);
    const hosts = await shadows(page);
    assert.deepEqual(errors, [], "client bundles should not throw");

    // Kept: the client does not re-render over server markup.
    assert.equal(hosts["my-counter"], "<p>count: 3</p>");
    assert.equal(hosts["c-counter"], "<p>count: 3</p>");
    // Replaced: these components re-render on connect with no props, so the server markup is lost.
    assert.equal(hosts["my-card"], '<ul class="card"></ul>');
    assert.equal(hosts["my-badge"], '<span class="badge">new</span>');
    // Duplicated: these need their own hydration entry points.
    assert.equal((hosts["lit-counter"].match(/count:/g) ?? []).length, 2);
    assert.equal((hosts["stencil-counter"].match(/count:/g) ?? []).length, 2);
    // FAST: the start attribute reaches the property on the client.
    assert.equal(hosts["fast-counter"], "<!----><p>count: 3<!----></p>");
    await page.close();
  },
);

test("replace mode (clearServerShadowRootsScript) renders each framework once", { skip }, async () => {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`file://${fixture("dsd-hydrate-replace.html")}`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const hosts = await shadows(page);
  assert.deepEqual(errors, [], "client bundles should not throw");
  assert.equal((hosts["lit-counter"].match(/count:/g) ?? []).length, 1);
  assert.equal(hosts["stencil-counter"], "<p>count: 3</p>");
  assert.equal(hosts["fast-counter"], "<!----><p>count: 3<!----></p>");
  assert.equal(hosts["c-counter"], "<p>count: 3</p>");
  await page.close();
});
