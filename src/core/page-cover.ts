/** An area of the window, in the coordinates of getBoundingClientRect. */
export type Area = { left: number; top: number; right: number; bottom: number };
export type Cover = {
  /** The area lies on a line of the page's text or on one of its buttons. */
  over: boolean;
  /** Some line or button of the page passes under the area as it scrolls.
   * What is fixed to the window does not: it is there or it is not. */
  passing: boolean;
  /** How far what the area lies on stays from the window's edge, on the side
   * the area is nearest to: the room for a strip that covers none of it. */
  room: number;
};

const CONTROLS =
  "a[href], button, input, select, textarea, summary, [role=button]";
/** What is never read on the page. */
const UNREAD = "dialog, script, style, noscript, template, .sr-only, [inert]";
/** A control larger than this both ways is a picture or a card: a floating
 * control on its corner leaves it readable and easy to press. The words on it
 * count as text. */
const LARGE = 160;
/** A line's box is taller than its letters: an edge this close is beside the
 * area, not under it. */
const LEADING = 4;

/** What is left of `areas` inside `box`: an ellipsis, a carousel or a collapsed
 * panel cuts the rest. `position` is that of the content: a box does not cut
 * what is positioned outside it. `moves`: they scroll with the page. */
function cut(areas: Area[], box: Element | null, position: string) {
  for (; box && box !== document.body; box = box.parentElement) {
    if (position === "fixed") break;
    const style = getComputedStyle(box);
    if (
      position === "absolute" &&
      style.position === "static" &&
      style.transform === "none"
    )
      continue;
    position = style.position;
    const x = style.overflowX !== "visible";
    const y = style.overflowY !== "visible";
    if (!x && !y) continue;
    const clip = box.getBoundingClientRect();
    areas = areas.map(({ left, top, right, bottom }) => ({
      left: x ? Math.max(left, clip.left) : left,
      top: y ? Math.max(top, clip.top) : top,
      right: x ? Math.min(right, clip.right) : right,
      bottom: y ? Math.min(bottom, clip.bottom) : bottom,
    }));
  }
  return { areas, moves: position !== "fixed" };
}

/**
 * What the page shows under each area of a window `width` wide: lines of text,
 * not the whole boxes of their paragraphs, and controls, each without the part
 * an ellipsis or a carousel cuts off. A plugin's section in the page counts
 * like the rest of it; what a plugin fixes to the window does not, since their
 * own coordinator keeps those apart. It reads the layout of the whole page
 * once, so call it when the page stands still, never per frame.
 */
export function coverOf(areas: readonly Area[], width: number): Cover[] {
  const result = areas.map(() => ({
    over: false,
    passing: false,
    room: width,
  }));
  const beside = (rect: Area) =>
    rect.right - rect.left > 1 &&
    rect.bottom - rect.top > 1 &&
    areas.some((area) => rect.left < area.right && rect.right > area.left);
  // Text that has not faded in yet will pass, but is not under anything now.
  const shown = (element: Element, opacityProperty: boolean) =>
    element.checkVisibility?.({ opacityProperty, visibilityProperty: true }) ??
    true;
  const note = (rect: Area, visible: boolean, moves: boolean) =>
    areas.forEach((area, index) => {
      if (rect.left >= area.right || rect.right <= area.left) return;
      const cover = result[index];
      cover.passing ||= moves;
      if (
        !visible ||
        rect.top + LEADING >= area.bottom ||
        rect.bottom - LEADING <= area.top
      )
        return;
      cover.over = true;
      const atRight = area.left + area.right > width;
      const room = atRight ? width - rect.right : rect.left;
      cover.room = Math.max(0, Math.min(cover.room, room));
    });

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.nodeValue?.trim() || !parent) continue;
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter(beside);
    if (!lines.length || parent.closest(UNREAD) || !shown(parent, false))
      continue;
    const visible = shown(parent, true);
    const left = cut(lines, parent, "static");
    if (!left.moves && parent.closest("[data-plugin]")) continue;
    for (const line of left.areas)
      if (beside(line)) note(line, visible, left.moves);
  }
  for (const control of document.querySelectorAll(CONTROLS)) {
    const rect = control.getBoundingClientRect();
    if (rect.width >= LARGE && rect.height >= LARGE) continue;
    if (!beside(rect) || control.closest(UNREAD) || !shown(control, false))
      continue;
    const { position } = getComputedStyle(control);
    const left = cut([rect], control.parentElement, position);
    if (!left.moves && control.closest("[data-plugin]")) continue;
    const [part] = left.areas;
    if (beside(part)) note(part, shown(control, true), left.moves);
  }
  return result;
}
