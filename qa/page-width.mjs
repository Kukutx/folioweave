/**
 * What of the page a reader cannot see for lack of width; null when it fits.
 * `excess` is how far the page reaches past the window. Several templates hide
 * sideways overflow on the document, so there nothing scrolls and what sticks
 * out is cut off instead: the page is measured as if they did not. A page's
 * own wrapper or a fixed bar can cut off as well, so `cut` lists the text and
 * controls that the window's edge runs through. What scrolls sideways by
 * itself, decoration (aria-hidden) and the corner of a card that is one link
 * may; the card's words may not.
 */
export function pageOverflow(page) {
  return page.evaluate(() => {
    const roots = [document.documentElement, document.body];
    const styles = roots.map((root) => root.style.overflowX);
    for (const root of roots)
      root.style.setProperty("overflow-x", "visible", "important");
    const width = document.documentElement.clientWidth;
    const excess = document.documentElement.scrollWidth - width;
    const shown = (element) =>
      element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      });
    const describe = (element) =>
      element.tagName.toLowerCase() +
      (element.id ? `#${element.id}` : "") +
      [...element.classList]
        .slice(0, 2)
        .map((name) => `.${name}`)
        .join("");
    const offenders =
      excess <= 0
        ? []
        : [...document.body.querySelectorAll("*")]
            .filter((element) => {
              const box = element.getBoundingClientRect();
              // A closed panel waiting beside the window is not the cause.
              return box.width > 0 && box.right > width + 1 && shown(element);
            })
            .filter(
              (element, _index, all) =>
                !all.some(
                  (other) => other !== element && other.contains(element),
                ),
            )
            .slice(0, 3)
            .map(describe);

    const across = (box) =>
      box.width > 1 &&
      box.height > 1 &&
      ((box.left < width - 1 && box.right > width + 1) ||
        (box.left < -1 && box.right > 1));
    /** The window's edge cuts it off, not a frame of its own. */
    const byPage = (element) => {
      if (
        element.closest(
          "[aria-hidden=true], dialog, script, style, noscript, .sr-only, [inert]",
        ) ||
        !shown(element)
      )
        return false;
      for (let at = element; at && at !== document.body;) {
        const { position, overflowX } = getComputedStyle(at);
        if (overflowX === "auto" || overflowX === "scroll") return false;
        // A frame narrower than the window cuts it off, as an ellipsis does.
        if (
          overflowX !== "visible" &&
          at.getBoundingClientRect().width < width - 1
        )
          return false;
        // Our own controls peek round the edge on purpose.
        if (position === "fixed") return !at.closest("[data-plugin]");
        at = position === "absolute" ? at.offsetParent : at.parentElement;
      }
      return true;
    };
    const cut = new Set();
    const range = document.createRange();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue.trim();
      if (!text) continue;
      range.selectNodeContents(node);
      if (
        [...range.getClientRects()].some(across) &&
        byPage(node.parentElement)
      )
        cut.add(`the text "${text.slice(0, 40)}"`);
    }
    for (const control of document.querySelectorAll(
      "a[href], button, input, select, textarea, summary, [role=button]",
    )) {
      const box = control.getBoundingClientRect();
      if (box.width >= 160 && box.height >= 160) continue;
      if (across(box) && byPage(control))
        cut.add(`the control ${describe(control)}`);
    }

    roots.forEach((root, index) => {
      root.style.overflowX = styles[index];
    });
    return excess > 0 || cut.size
      ? { excess, offenders, cut: [...cut].slice(0, 5) }
      : null;
  });
}
