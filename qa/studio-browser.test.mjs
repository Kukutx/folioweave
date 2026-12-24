// Studio in a real browser: what an author has typed is never lost, whatever
// happens to the files, the page's requests or Studio itself meanwhile.
//
//   npm run qa:studio
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";
import { DEMO_PROFILE, PROFILE_FILE } from "../src/core/profile-files.mjs";
import { resolveChromePath } from "./chrome.mjs";
import { copyProject } from "./project-sandbox.mjs";

const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Starts Studio in `root`, as on a feature branch, where any profile
 * publishes; returns what stops it. */
async function startStudio(root, port) {
  const child = spawn(
    process.execPath,
    [path.join(root, "scripts/studio.mjs"), "--port", String(port)],
    {
      cwd: root,
      env: { ...process.env, BOUNDARY_TARGET: "studio-test" },
      windowsHide: true,
    },
  );
  const stop = () =>
    child.exitCode !== null || child.signalCode !== null
      ? Promise.resolve()
      : new Promise((resolve) => {
          child.once("exit", resolve);
          child.kill();
        });
  await new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => /Studio:/.test(chunk) && resolve());
    child.once("exit", (code) => reject(new Error(`Studio stopped (${code})`)));
  });
  return stop;
}

test("what an author typed in Studio is never lost", async (t) => {
  const root = copyProject("studio-browser-");
  const file = path.join(root, PROFILE_FILE);
  // The example profile: in a site's own, a plugin switched on here may be on.
  fs.copyFileSync(path.join(root, DEMO_PROFILE), file);
  const profile = () => JSON.parse(fs.readFileSync(file, "utf8"));
  const port = await freePort();
  let stop = await startStudio(root, port);
  const browser = await chromium.launch({
    executablePath: resolveChromePath(),
    headless: true,
  });
  // In this order: a running Studio holds the directory on Windows.
  t.after(async () => {
    await browser.close();
    await stop();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const page = await browser.newPage({ locale: "en-US" });
  page.setDefaultTimeout(15_000);
  const asked = [];
  let answer = false;
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    return answer ? dialog.accept() : dialog.dismiss();
  });
  await page.goto(`http://127.0.0.1:${port}`);
  const editor = page.locator("#editor");
  const save = page.locator("#save");
  const error = page.locator("#editor-error");
  const typed = async () => JSON.parse(await editor.inputValue());
  const choose = (id) => page.locator(`#part-block-${id}`).click();
  const saved = (label) =>
    page.getByText(`${label} is saved and published`).waitFor();
  const refused = () =>
    error.filter({ hasText: "changed since this page loaded" }).waitFor();
  const describe = async (description) =>
    editor.fill(JSON.stringify({ ...(await typed()), description }));
  /** Another editor changes site.json. */
  const elsewhere = (change) => {
    const next = profile();
    change(next);
    fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
  };
  /** Switches the template and waits for the parts it offers. */
  const switchTo = async (name) => {
    const answered = page.waitForResponse("**/api/content");
    await applyButton(name).click();
    await answered;
    await page.getByText(`The site now uses ${name}`).waitFor();
  };
  /** Presses, and runs `act` before the answer to `url` arrives. */
  const whileWaiting = async (url, press, act) => {
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route(url, async (route) => {
      await held;
      await route.continue();
    });
    const answered = page.waitForResponse(url);
    await press();
    await act();
    const read = page.waitForResponse("**/api/content");
    release();
    await answered;
    await page.unroute(url);
    // A switch asks for the parts again; a save brings them along.
    if (!url.includes("/api/content")) await read;
    else read.catch(() => {});
  };
  const toggle = (name) => page.getByRole("switch", { name, exact: true });
  const applyButton = (name) =>
    page
      .locator("#grid > *", {
        has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }),
      })
      .locator(".use");

  await t.test("what is typed during a save is a new edit", async () => {
    await choose("seo");
    await describe("Saved.");
    await whileWaiting(
      "**/api/content/block/seo",
      () => save.click(),
      () => describe("Typed meanwhile."),
    );
    await saved("Search and sharing");
    assert.equal(profile().seo.description, "Saved.");
    assert.equal((await typed()).description, "Typed meanwhile.");
    const answered = page.waitForResponse("**/api/content/block/seo");
    await save.click();
    await answered;
    assert.equal(profile().seo.description, "Typed meanwhile.");
  });

  await t.test("what is typed during a switch stays", async () => {
    await whileWaiting(
      "**/api/template/pond/use",
      () => applyButton("Pond").click(),
      () => describe("During the template."),
    );
    assert.equal((await typed()).description, "During the template.");
    await whileWaiting(
      "**/api/plugin/badge/enable",
      () => toggle("Work badge").click(),
      () => describe("During the plugin."),
    );
    assert.equal((await typed()).description, "During the plugin.");
    await save.click();
    await saved("Search and sharing");
    assert.equal(profile().seo.description, "During the plugin.");
    assert.equal(profile().template.id, "pond");
    assert.equal(profile().plugins.badge.enabled, true);
  });

  await t.test("an edit made elsewhere survives every switch", async () => {
    await describe("Typed in Studio.");
    elsewhere((next) => (next.seo.description = "Typed elsewhere."));
    const kept = async () => {
      await save.click();
      await refused();
      assert.equal(profile().seo.description, "Typed elsewhere.");
      assert.equal((await typed()).description, "Typed in Studio.");
    };
    await switchTo("Classic");
    await switchTo("Pond");
    await kept();
    await switchTo("Stack");
    await kept();
  });

  await t.test("after Discard every part can be edited again", async () => {
    const answered = page.waitForResponse("**/api/content");
    await page.locator("#discard").click();
    await answered;
    assert.equal(await error.isVisible(), false);
    assert.equal((await typed()).description, "Typed elsewhere.");
    await choose("hero");
    await editor.press("Control+End");
    await editor.press("Enter");
    await save.click();
    await saved("Opening");
    await choose("seo");
    await describe("Typed after it.");
    await save.click();
    await saved("Search and sharing");
    assert.equal(profile().seo.description, "Typed after it.");
    assert.deepEqual(asked, []);
  });

  await t.test("a part removed elsewhere is not put back unseen", async () => {
    await choose("interlude");
    await editor.fill('{ "title": "Typed in Studio." }');
    elsewhere((next) => delete next.interlude);
    await switchTo("Pond");
    await choose("interlude");
    assert.deepEqual(await typed(), { title: "Typed in Studio." });
    await save.click();
    await refused();
    assert.equal(profile().interlude, undefined);
    answer = true;
    await choose("seo");
    assert.match(asked.pop(), /unsaved changes/);
    assert.deepEqual(await typed(), profile().seo);
    answer = false;
  });

  await t.test("settings stay with their template and plugin", async () => {
    const mine = { mine: true };
    await page.locator("#part-settings-pond").click();
    await editor.fill(JSON.stringify(mine));
    await switchTo("Stack");
    assert.deepEqual(await typed(), mine);
    await switchTo("Pond");
    assert.deepEqual(await typed(), mine);
    answer = true;
    await page.locator("#part-options-badge").click();
    asked.length = 0;
    answer = false;
    await editor.fill(JSON.stringify(mine));
    const answered = page.waitForResponse("**/api/content");
    await toggle("Work badge").click();
    await answered;
    assert.deepEqual(await typed(), mine);
    assert.equal(profile().plugins.badge.enabled, false);
    assert.deepEqual(asked, []);
    answer = true;
    await choose("seo");
    answer = false;
  });

  await t.test(
    "a part that is too large is refused with its size",
    async () => {
      await choose("seo");
      await editor.fill(JSON.stringify({ description: "x".repeat(5_000_000) }));
      await save.click();
      await error.filter({ hasText: "more than 1000 KB" }).waitFor();
      assert.equal((await typed()).description.length, 5_000_000);
    },
  );

  await t.test(
    "a Studio started again says so, and keeps the text",
    async () => {
      await editor.fill('{ "description": "Still here." }');
      await stop();
      await save.click();
      await error.filter({ hasText: "Studio does not answer" }).waitFor();
      stop = await startStudio(root, port);
      await save.click();
      await error.filter({ hasText: "started again" }).waitFor();
      assert.equal((await typed()).description, "Still here.");
    },
  );
});
