// The collapsed floating plugins (the launcher's drop, the music record) never
// rest on the page's text or its buttons, at any scroll position, and the
// space they step back from takes no presses meant for the page
// (docs/PLUGINS.md, "Shared floating surfaces").

/** A stop lasts a little longer than the coordinator waits before it reads
 * the page (STILL in src/extension/floating-surfaces.ts). */
const STOP = 340;
const MAX_STOPS = 14;

/** What each collapsed control covers in the page's current position. */
function read(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const shown = (element) =>
      element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      });
    const problems = [];
    const controls = [];
    for (const root of document.querySelectorAll(
      '[data-plugin="launcher"][data-open="false"], [data-plugin="music"][data-expanded="false"][data-position="right"]',
    )) {
      const button = root.querySelector('button[aria-expanded="false"]');
      if (!button || !shown(button)) continue;
      const launcher = root.dataset.plugin === "launcher";
      const box = (
        launcher ? button : button.parentElement
      ).getBoundingClientRect();
      // The drop is drawn in the middle of its canvas; the record fills its own.
      const x = launcher ? box.width * 0.225 : 0;
      const y = launcher ? box.height * 0.11 : 0;
      const painted = {
        left: Math.max(0, box.left + x),
        right: Math.min(width, box.right - x),
        top: Math.max(0, box.top + y),
        bottom: Math.min(height, box.bottom - y),
      };
      if (painted.right - painted.left < 1) {
        problems.push(`${root.dataset.plugin} is out of the window`);
        continue;
      }
      controls.push({ root, button, painted, name: root.dataset.plugin });
    }
    const under = (rect, area) =>
      rect.left + 1 < area.right &&
      rect.right - 1 > area.left &&
      rect.top + 4 < area.bottom &&
      rect.bottom - 4 > area.top;
    // A plugin's section in the page is the page's own; what a plugin fixes to
    // the window keeps clear of the others by itself.
    const floats = (element) => {
      let at = element.closest("[data-plugin]") && element;
      while (at && getComputedStyle(at).position !== "fixed")
        at = at.parentElement;
      return Boolean(at);
    };
    const ofPage = (element) =>
      !element.closest("dialog, script, style, noscript, .sr-only, [inert]") &&
      !floats(element) &&
      shown(element);
    // What an ellipsis, a carousel or a collapsed panel cuts off is not on the
    // page: the part of the box its ancestors leave in sight.
    const inSight = (rect, element, box = element.parentElement) => {
      let { left, right, top, bottom } = rect;
      let { position } = getComputedStyle(element);
      if (box === element) position = "static";
      for (; box && box !== document.body; box = box.parentElement) {
        if (position === "fixed") break;
        const style = getComputedStyle(box);
        if (position === "absolute" && style.position === "static") continue;
        position = style.position;
        const edge = box.getBoundingClientRect();
        if (style.overflowX !== "visible") {
          left = Math.max(left, edge.left);
          right = Math.min(right, edge.right);
        }
        if (style.overflowY !== "visible") {
          top = Math.max(top, edge.top);
          bottom = Math.min(bottom, edge.bottom);
        }
      }
      return { left, right, top, bottom };
    };

    const range = document.createRange();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue.trim();
      if (!text) continue;
      range.selectNodeContents(node);
      for (const line of range.getClientRects())
        for (const { name, painted } of controls)
          if (
            line.width > 1 &&
            line.height > 1 &&
            under(line, painted) &&
            ofPage(node.parentElement) &&
            under(
              inSight(line, node.parentElement, node.parentElement),
              painted,
            )
          )
            problems.push(`${name} covers the text "${text.slice(0, 40)}"`);
    }
    for (const button of document.querySelectorAll(
      "a[href], button, input, select, textarea, summary, [role=button]",
    )) {
      const box = button.getBoundingClientRect();
      // A picture or a card stays readable and easy to press around a corner.
      if (box.width >= 160 && box.height >= 160) continue;
      for (const { name, painted } of controls)
        if (
          under(box, painted) &&
          ofPage(button) &&
          under(inSight(box, button), painted)
        )
          problems.push(
            `${name} covers the control "${(button.ariaLabel || button.textContent).trim().slice(0, 40)}"`,
          );
    }
    let peeking = 0;
    for (const { root, button, painted, name } of controls) {
      const hit = document.elementFromPoint(
        (painted.left + painted.right) / 2,
        (painted.top + painted.bottom) / 2,
      );
      if (!hit || !root.contains(hit))
        problems.push(`${name} does not take a press on the part in sight`);
      // Where the control would stand: the page's own while it peeks, and the
      // control's again from the moment it starts back.
      if (root.dataset.floatingOver !== "true") continue;
      const place = root.getBoundingClientRect();
      if (button.getBoundingClientRect().left < place.right - 24) continue;
      peeking++;
      const left = document.elementFromPoint(
        place.left + 4,
        (place.top + place.bottom) / 2,
      );
      if (left && root.contains(left))
        problems.push(`${name} takes presses from the page while it peeks`);
    }
    return { controls: controls.map(({ name }) => name), peeking, problems };
  });
}

/**
 * Reads the page at its top and at stops all the way down, each approached
 * from below as well, since a template may hide the controls while a reader
 * scrolls down. Returns the problems with the stop each was seen at, the
 * controls that were in sight, and how often one was peeking.
 */
export async function floatingCover(page) {
  const problems = new Map();
  const seen = new Set();
  let peeked = 0;
  const stop = async (at) => {
    await page.waitForTimeout(STOP);
    const state = await read(page);
    for (const name of state.controls) seen.add(name);
    peeked += state.peeking;
    for (const problem of state.problems)
      if (!problems.has(problem)) problems.set(problem, at);
  };
  await page.evaluate(() => window.scrollTo(0, 0));
  await stop(0);
  const { height, total } = await page.evaluate(() => ({
    height: window.innerHeight,
    total: document.documentElement.scrollHeight,
  }));
  const last = Math.max(0, total - height);
  const step = Math.max(height * 0.45, last / MAX_STOPS);
  for (let y = step; y < last + step; y += step) {
    const at = Math.round(Math.min(y, last));
    await page.evaluate((top) => window.scrollTo(0, top), at);
    await page.waitForTimeout(40);
    await page.evaluate(() => window.scrollBy(0, -12));
    await stop(at);
  }
  // Leaves the page settled at its top: a template that paints by scroll
  // position still shows the end of the page until its next frame.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(STOP);
  return {
    seen: [...seen],
    peeked,
    problems: [...problems].map(([problem, at]) => `${problem} (at ${at}px)`),
  };
}
