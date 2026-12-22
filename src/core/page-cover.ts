/** An area of the window, in the coordinates of getBoundingClientRect. */
export type Area = { left: number; top: number; right: number; bottom: number };
export type Cover = {
  /** The area lies on a line of the page's text or on one of its buttons. */
  over: boolean;
  /** Some line or button of the page passes under the area as it scrolls. */
  passing: boolean;
};

const CONTROLS =
  "a[href], button, input, select, textarea, summary, [role=button]";
/** Floating controls themselves, and what is never read on the page. */
const OUTSIDE =
  "[data-plugin], dialog, script, style, noscript, template, .sr-only, [inert]";
/** A control larger than this both ways is a picture or a card: a floating
 * control on its corner leaves it readable and easy to press. The words on it
 * count as text. */
const LARGE = 160;
/** A line's box is taller than its letters: an edge this close is beside the
 * area, not under it. */
const LEADING = 4;

/**
 * What the page shows under each area: lines of text, not the whole boxes of
 * their paragraphs, and controls. It reads the layout of the whole page once,
 * so call it when the page stands still, never per frame.
 */
export function coverOf(areas: readonly Area[]): Cover[] {
  const result = areas.map(() => ({ over: false, passing: false }));
  const beside = (rect: DOMRect) =>
    rect.width > 1 &&
    rect.height > 1 &&
    areas.some((area) => rect.left < area.right && rect.right > area.left);
  // Text that has not faded in yet will pass, but is not under anything now.
  const shown = (element: Element, opacityProperty: boolean) =>
    element.checkVisibility?.({ opacityProperty, visibilityProperty: true }) ??
    true;
  const note = (rect: DOMRect, visible: boolean) =>
    areas.forEach((area, index) => {
      if (rect.left >= area.right || rect.right <= area.left) return;
      result[index].passing = true;
      if (
        visible &&
        rect.top + LEADING < area.bottom &&
        rect.bottom - LEADING > area.top
      )
        result[index].over = true;
    });

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.nodeValue?.trim() || !parent) continue;
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter(beside);
    if (!lines.length || parent.closest(OUTSIDE) || !shown(parent, false))
      continue;
    const visible = shown(parent, true);
    for (const line of lines) note(line, visible);
  }
  for (const control of document.querySelectorAll(CONTROLS)) {
    const rect = control.getBoundingClientRect();
    if (rect.width >= LARGE && rect.height >= LARGE) continue;
    if (!beside(rect) || control.closest(OUTSIDE) || !shown(control, false))
      continue;
    note(rect, shown(control, true));
  }
  return result;
}
