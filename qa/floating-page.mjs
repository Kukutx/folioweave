// How the floating plugins' coordinator judges a page (src/core/page-cover.ts,
// src/extension/floating-surfaces.ts), and what the width check finds
// (qa/page-width.mjs), on small pages made for one question each.
//
//   npm run qa:floating
//
// The real modules run in Chromium against real layout; no site is built.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { resolveChromePath } from "./chrome.mjs";
import { floatingCover } from "./floating-cover.mjs";
import { pageOverflow } from "./page-width.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { outputFiles } = await build({
  entryPoints: [path.join(root, "src/extension/floating-surfaces.ts")],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "Floating",
});

/** Longer than the coordinator's own waits (STILL), both of them. */
const SETTLE = 1700;
const WORDS = "Words of the page that a reader wants to read. ".repeat(40);
const CONTROL = `<div id="surface" data-plugin="launcher" data-open="false"
  style="position: fixed; right: 9px; bottom: 100px; width: 56px; height: 80px">
  <button aria-expanded="false" style="width: 100%; height: 100%">Menu</button>
</div>`;

const browser = await chromium.launch({
  executablePath: resolveChromePath(),
  headless: true,
});

/** A page with one floating control; `changes` lists what it was told since. */
async function open(width, body) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  await page.setContent(
    `<!doctype html><style>body { margin: 0 }</style>${body}${CONTROL}`,
  );
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.evaluate(() => {
    const surface = document.querySelector("#surface");
    window.changes = [];
    surface.addEventListener("floatingover", () =>
      window.changes.push(surface.dataset.floatingOver),
    );
    window.Floating.registerFloatingSurface(surface);
  });
  await page.waitForTimeout(SETTLE);
  return {
    page,
    over: () =>
      page.evaluate(
        () => document.querySelector("#surface").dataset.floatingOver,
      ),
    /** What the control was told while `act` happened and settled. */
    async during(act) {
      await page.evaluate(() => (window.changes = []));
      await page.evaluate(act);
      await page.waitForTimeout(SETTLE);
      return page.evaluate(() => window.changes);
    },
  };
}

const cases = {
  "a plugin's section in the page counts like the rest of it": async () => {
    const { page, over } = await open(
      390,
      `<section data-plugin="contact-form" style="height: 1400px">
        <p>${WORDS.repeat(2)}</p>
      </section>`,
    );
    assert.equal(await over(), "true");
    // The check sees it too, so a control that stayed there would fail it.
    const { problems } = await floatingCover(page);
    assert.match(problems.join("\n"), /launcher covers the text/);
  },
  "a control fixed beside it moves nothing as the page scrolls": async () => {
    const { over, during } = await open(
      1440,
      `<div style="width: 900px; height: 3000px">${WORDS}</div>
       <button style="position: fixed; right: 9px; bottom: 16px">Home</button>`,
    );
    assert.equal(await over(), "false");
    assert.deepEqual(await during(() => window.scrollTo(0, 500)), []);
  },
  "a control fixed under it counts, scrolling or not": async () => {
    const { over, during } = await open(
      1440,
      `<div style="width: 900px; height: 3000px">${WORDS}</div>
       <button style="position: fixed; right: 9px; bottom: 120px">Home</button>`,
    );
    assert.equal(await over(), "true");
    assert.deepEqual(await during(() => window.scrollTo(0, 500)), []);
  },
  "text that passes puts it aside at once, and it returns": async () => {
    const { over, during } = await open(
      390,
      `<div style="height: 1500px"></div><p>${WORDS}</p>
       <div style="height: 2500px"></div>`,
    );
    assert.equal(await over(), "false");
    const passed = await during(async () => {
      for (const top of [700, 900, 1400, 2400]) {
        window.scrollTo(0, top);
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
    });
    assert.deepEqual(passed, ["true", "false"]);
  },
  "a new control never flashes over text that is still to fade in":
    async () => {
      const { page } = await open(
        390,
        `<p style="margin-top: 600px; opacity: 0">${WORDS}</p>`,
      );
      assert.deepEqual(await page.evaluate(() => window.changes), [
        "true",
        "false",
      ]);
    },
  "text cut off by a frame is not under it": async () => {
    const { over } = await open(
      1440,
      `<div style="width: 1000px; height: 800px; overflow: hidden">
        <p style="width: 1430px">${WORDS.repeat(6)}</p>
      </div>`,
    );
    assert.equal(await over(), "false");
  },
  "text placed past a frame that does not hold it is": async () => {
    const { over } = await open(
      390,
      `<div style="width: 100px; height: 100px; overflow: hidden">
        <p style="position: absolute; top: 600px; right: 0">${WORDS}</p>
      </div>`,
    );
    assert.equal(await over(), "true");
  },
  "a track that scrolls by itself is read once it stops": async () => {
    const { over, during } = await open(
      390,
      `<div id="track" style="height: 800px; overflow-x: auto">
        <p style="width: 200px; margin: 500px 0 0 600px">${WORDS}</p>
      </div>
      <p style="margin-top: 900px">${WORDS}</p>`,
    );
    assert.equal(await over(), "false");
    assert.deepEqual(
      await during(() => (document.querySelector("#track").scrollLeft = 40)),
      [],
      "the page's own text does not pass while only the track moves",
    );
    assert.deepEqual(
      await during(() => (document.querySelector("#track").scrollLeft = 390)),
      ["true"],
    );
  },
  "text changed by a press is read": async () => {
    const { over, during } = await open(
      390,
      `<button id="tab" style="position: absolute; left: 0">Tab</button>
       <div id="panel" style="height: 800px"></div>`,
    );
    assert.equal(await over(), "false");
    const words = await during(() => {
      const tab = document.querySelector("#tab");
      tab.onclick = (event) => {
        event.stopPropagation();
        document.querySelector("#panel").innerText = "Other words ".repeat(300);
      };
      tab.click();
    });
    assert.deepEqual(words, ["true"]);
  },
  "what lay under an open panel is forgotten when it closes": async () => {
    const { page, over, during } = await open(
      390,
      `<div style="width: 200px; padding-top: 600px">${WORDS}</div>`,
    );
    assert.equal(await over(), "false");
    const size = (width) =>
      page.addStyleTag({
        content: `#surface { width: ${width}px !important }`,
      });
    await size(320);
    await page.waitForTimeout(SETTLE);
    assert.equal(await over(), "true", "open, it lies on the text");
    await size(56);
    await page.waitForTimeout(100);
    assert.equal(await over(), "false", "closed, it is back at once");
    assert.deepEqual(await during(() => {}), [], "and stays");
  },
  "the width check": async () => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 800 },
    });
    const wide = '<a href="#x" style="display: block; width: 500px">Cut</a>';
    const line = `<p style="white-space: nowrap">${WORDS}</p>`;
    const check = async (body) => {
      await page.setContent(
        `<!doctype html><style>body { margin: 0 }</style>${body}`,
      );
      return pageOverflow(page);
    };
    assert.equal(await check("<main>Fits</main>"), null);
    assert.ok((await check(`<main>${wide}</main>`)).excess > 0);
    for (const cut of [
      `<main style="overflow-x: clip">${wide}</main>`,
      `<main style="overflow: hidden">${line}</main>`,
      `<header style="position: fixed; left: 0; width: 500px">${wide}</header>`,
    ])
      assert.equal((await check(cut))?.cut.length, 1, cut.slice(0, 40));
    for (const fine of [
      `<main style="overflow-x: auto">${wide}</main>`,
      `<main style="overflow: hidden"><div aria-hidden="true">${line}</div></main>`,
      `<main><div style="width: 200px; overflow: hidden">${line}</div></main>`,
      `<main></main><div data-plugin="launcher" style="position: fixed; right: -30px">${wide}</div>`,
    ])
      assert.equal(await check(fine), null, fine.slice(0, 60));
  },
};

let failed = 0;
try {
  for (const [name, run] of Object.entries(cases))
    try {
      await run();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${name}\n${error.message}`);
    }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
