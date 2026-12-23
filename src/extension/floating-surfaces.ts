"use client";

import { useCallback } from "react";
import { layoutFloating } from "../core/floating-layout.ts";
import { coverOf } from "../core/page-cover.ts";

type Entry = {
  element: HTMLElement;
  priority: number;
  x: number;
  y: number;
  width: number;
  /** Text or buttons pass under the surface as the page scrolls. */
  passing: boolean;
};
const entries = new Map<HTMLElement, Entry>();
let observer: ResizeObserver | undefined;
let frame = 0;
let panel: { element: HTMLElement; close: () => void } | undefined;
/** The page is read once it has stood still this long, and again when what
 * fades in after a scroll, late fonts and pictures have settled. */
const STILL = [240, 1400];
let still: ReturnType<typeof setTimeout>[] = [];
const LISTENING = { passive: true, capture: true };

function mark({ element }: Entry, over: boolean) {
  if (element.dataset.floatingOver === String(over)) return;
  element.dataset.floatingOver = String(over);
  element.dispatchEvent(new Event("floatingover"));
}

/** Say which surfaces lie on the page's text or buttons. `moving`: judge by
 * everything that can pass under them. */
function readPage(moving = false) {
  const members = [...entries.values()];
  const covers = coverOf(
    members.map(({ element }) => element.getBoundingClientRect()),
    document.documentElement.clientWidth,
  );
  members.forEach((entry, index) => {
    const { over, passing, room } = covers[index];
    entry.passing = passing;
    // Kept while the page moves and while nothing is under the surface, so the
    // strip has its width when the surface steps aside again.
    if (over)
      entry.element.style.setProperty(
        "--fw-floating-room",
        `${Math.floor(room)}px`,
      );
    mark(entry, over || (moving && passing));
  });
}

function readPageWhenStill() {
  still.forEach(clearTimeout);
  still = STILL.map((delay) => setTimeout(readPage, delay));
}

/** While the page moves nothing is measured: a surface in the way of the
 * text steps aside at once and returns, if there is room, when it stops. A
 * part of the page that scrolls by itself is read once it stops. */
function onScroll(event: Event) {
  if (event.target === document || event.target === window)
    for (const entry of entries.values()) if (entry.passing) mark(entry, true);
  readPageWhenStill();
}

function layout() {
  frame = 0;
  const members = [...entries.values()];
  const arrived = members.some(
    ({ element }) => element.dataset.floatingOver === undefined,
  );
  // Read all geometry before writing styles, including during capsule expansion.
  const anchors = members.map(({ element, priority, x, y }) => {
    const rect = element.getBoundingClientRect();
    return {
      x: rect.x - x,
      y: rect.y - y,
      width: rect.width,
      height: rect.height,
      priority,
    };
  });
  const viewport = window.visualViewport;
  const positions = layoutFloating(anchors, {
    x: (viewport?.offsetLeft ?? 0) + 8,
    y: (viewport?.offsetTop ?? 0) + 8,
    width: Math.max(0, (viewport?.width ?? innerWidth) - 16),
    height: Math.max(0, (viewport?.height ?? innerHeight) - 16),
  });
  members.forEach((entry, index) => {
    const position = positions[index],
      anchor = anchors[index];
    // What lay under an open player says nothing about the record it became.
    if (entry.width && entry.width !== anchor.width) mark(entry, false);
    entry.width = anchor.width;
    const x = Math.round((position.x - anchor.x) * 100) / 100;
    const y = Math.round((position.y - anchor.y) * 100) / 100;
    entry.element.dataset.floatingCrowded = String(position.crowded);
    if (entry.x === x && entry.y === y) return;
    entry.x = x;
    entry.y = y;
    entry.element.style.setProperty("--fw-float-x", `${x}px`);
    entry.element.style.setProperty("--fw-float-y", `${y}px`);
    entry.element.dispatchEvent(new Event("floatinglayout"));
  });
  // A new surface never flashes over text that is still fading in.
  if (arrived) readPage(true);
  readPageWhenStill();
}

/** Coalesced, event-driven; no idle animation loop or React progress updates. */
export function refreshFloatingLayout() {
  if (entries.size && !frame) frame = requestAnimationFrame(layout);
}

export function registerFloatingSurface(element: HTMLElement, priority = 0) {
  if (!element.dataset.plugin)
    throw new Error(
      "Floating coordination accepts only plugin-owned roots with data-plugin; native site controls must not be registered.",
    );
  if (entries.has(element))
    throw new Error("Floating surface is already registered");
  const entry = { element, priority, x: 0, y: 0, width: 0, passing: false };
  entries.set(element, entry);
  if (!observer) {
    observer = new ResizeObserver(refreshFloatingLayout);
    // The page's own growth moves text under the surfaces.
    observer.observe(document.body);
    // Captured, so that a sideways track inside the page is heard as well; a
    // press can change the text in place, as a filter or a tab does.
    window.addEventListener("scroll", onScroll, LISTENING);
    window.addEventListener("click", readPageWhenStill, LISTENING);
    window.addEventListener("resize", refreshFloatingLayout);
    window.visualViewport?.addEventListener("resize", refreshFloatingLayout);
    window.visualViewport?.addEventListener("scroll", refreshFloatingLayout);
  }
  observer.observe(element);
  refreshFloatingLayout();
  return () => {
    if (entries.get(element) !== entry) return;
    entries.delete(element);
    observer?.unobserve(element);
    if (panel?.element === element) panel = undefined;
    element.style.removeProperty("--fw-float-x");
    element.style.removeProperty("--fw-float-y");
    element.style.removeProperty("--fw-floating-room");
    delete element.dataset.floatingCrowded;
    delete element.dataset.floatingOver;
    if (entries.size) refreshFloatingLayout();
    else {
      observer?.disconnect();
      observer = undefined;
      still.forEach(clearTimeout);
      still = [];
      window.removeEventListener("scroll", onScroll, LISTENING);
      window.removeEventListener("click", readPageWhenStill, LISTENING);
      window.removeEventListener("resize", refreshFloatingLayout);
      window.visualViewport?.removeEventListener(
        "resize",
        refreshFloatingLayout,
      );
      window.visualViewport?.removeEventListener(
        "scroll",
        refreshFloatingLayout,
      );
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

/** React 19 callback-ref cleanup also handles conditional mounts and Strict Mode. */
export function useFloatingSurface(priority = 0) {
  return useCallback(
    (element: HTMLElement | null) => {
      if (element) return registerFloatingSurface(element, priority);
    },
    [priority],
  );
}

/** Acquiring one nonmodal panel closes the previous panel without stealing focus. */
export function claimFloatingPanel(element: HTMLElement, close: () => void) {
  const previous = panel;
  const owner = { element, close };
  panel = owner;
  if (previous?.element !== element) previous?.close();
  return () => {
    if (panel === owner) panel = undefined;
  };
}
