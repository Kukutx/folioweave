import assert from "node:assert/strict";
import test from "node:test";
import {
  registerFloatingSurface,
  refreshFloatingLayout,
  claimFloatingPanel,
} from "../src/extension/floating-surfaces.ts";
import { coverOf } from "../src/core/page-cover.ts";

test("floating registry coalesces work, restores anchors and releases its last observer/listeners", () => {
  const originals = new Map();
  const install = (key, value) => {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  };
  class TrackedTarget extends EventTarget {
    listeners = new Set();
    addEventListener(name, fn) {
      super.addEventListener(name, fn);
      this.listeners.add(`${name}:${fn.name}`);
    }
    removeEventListener(name, fn) {
      super.removeEventListener(name, fn);
      this.listeners.delete(`${name}:${fn.name}`);
    }
  }
  // A page whose one line of text passes under the surfaces' column, 300px
  // further down the window than they are until the page scrolls.
  let lineTop = 600;
  const line = () => ({
    left: 200,
    right: 360,
    top: lineTop,
    bottom: lineTop + 20,
    width: 160,
    height: 20,
  });
  const paragraph = { closest: () => null, checkVisibility: () => true };
  const text = { nodeValue: "One line of the page", parentElement: paragraph };
  install("NodeFilter", { SHOW_TEXT: 4 });
  install("getComputedStyle", () => ({
    position: "static",
    transform: "none",
    overflowX: "visible",
    overflowY: "visible",
  }));
  install("document", {
    body: {},
    documentElement: { clientWidth: 390 },
    createTreeWalker: () => {
      const nodes = [text];
      return { nextNode: () => nodes.shift() ?? null };
    },
    createRange: () => ({
      selectNodeContents: () => {},
      getClientRects: () => [line()],
    }),
    querySelectorAll: () => [],
  });
  const clock = [];
  install("setTimeout", (fn, delay) => clock.push({ fn, delay }));
  install("clearTimeout", (id) => delete clock[id - 1]);
  const settle = () => {
    for (const { fn } of clock.splice(0).filter(Boolean)) fn();
  };
  class Surface extends EventTarget {
    dataset = { plugin: "fixture" };
    values = new Map();
    style = {
      setProperty: (key, value) => this.values.set(key, value),
      removeProperty: (key) => this.values.delete(key),
    };
    getBoundingClientRect() {
      const x = 240 + parseFloat(this.values.get("--fw-float-x") || "0");
      const y = 300 + parseFloat(this.values.get("--fw-float-y") || "0");
      return {
        x,
        y,
        width: 80,
        height: 80,
        left: x,
        top: y,
        right: x + 80,
        bottom: y + 80,
      };
    }
  }
  const win = new TrackedTarget();
  win.visualViewport = Object.assign(new TrackedTarget(), {
    width: 390,
    height: 844,
    offsetLeft: 0,
    offsetTop: 0,
  });
  let observed = 0,
    disconnected = 0,
    sequence = 0;
  const frames = new Map();
  const flush = () => {
    const work = [...frames.values()];
    frames.clear();
    work.forEach((fn) => fn());
  };
  install("window", win);
  install(
    "ResizeObserver",
    class {
      observe() {
        observed++;
      }
      unobserve() {
        observed--;
      }
      disconnect() {
        disconnected++;
      }
    },
  );
  install("requestAnimationFrame", (fn) => {
    const id = ++sequence;
    frames.set(id, fn);
    return id;
  });
  install("cancelAnimationFrame", (id) => frames.delete(id));
  const a = new Surface(),
    b = new Surface();
  let removeA, removeB;
  try {
    const native = new Surface();
    delete native.dataset.plugin;
    assert.throws(() => registerFloatingSurface(native), /plugin-owned/);
    assert.equal(frames.size, 0);
    assert.equal(observed, 0);
    assert.equal(native.values.size, 0);
    removeA = registerFloatingSurface(a, 10);
    removeB = registerFloatingSurface(b, 0);
    for (let i = 0; i < 50; i++) refreshFloatingLayout();
    assert.equal(frames.size, 1);
    flush();
    assert.equal(frames.size, 0, "no permanent RAF loop");
    assert.equal(observed, 3, "both surfaces and the page's own size");
    assert.equal(
      a.values.has("--fw-float-x"),
      false,
      "priority surface keeps its anchor",
    );
    const over = () => [a, b].map((surface) => surface.dataset.floatingOver);
    assert.deepEqual(
      over(),
      ["true", "true"],
      "a new surface waits aside while the page settles",
    );
    settle();
    assert.deepEqual(
      over(),
      ["false", "false"],
      "and steps out where nothing is under it",
    );
    let told = 0;
    a.addEventListener("floatingover", () => told++);
    win.dispatchEvent(new Event("scroll"));
    assert.deepEqual(
      over(),
      ["true", "true"],
      "text is passing: aside at once",
    );
    lineTop = 320;
    settle();
    assert.equal(over()[0], "true", "the page stopped with the line under it");
    assert.equal(
      a.values.get("--fw-floating-room"),
      "30px",
      "from the line's end to the edge of the window",
    );
    lineTop = 600;
    win.dispatchEvent(new Event("scroll"));
    settle();
    assert.equal(over()[0], "false");
    assert.equal(told, 2, "told of changes only");
    assert.ok(b.values.size > 0, "second surface moves aside");
    removeA();
    flush();
    assert.equal(b.values.get("--fw-float-x"), "0px");
    assert.equal(b.values.get("--fw-float-y"), "0px");
    removeB();
    removeB();
    assert.equal(observed, 1, "the page's size goes with the observer");
    assert.equal(disconnected, 1);
    settle();
    assert.equal(frames.size, 0);
    assert.equal(win.listeners.size, 0);
    assert.equal(win.visualViewport.listeners.size, 0);
    assert.equal(b.values.size, 0);
    assert.equal(b.dataset.floatingCrowded, undefined);
    assert.equal(b.dataset.floatingOver, undefined);
    const strictRemount = registerFloatingSurface(a);
    strictRemount();
    assert.equal(disconnected, 2);
  } finally {
    removeA?.();
    removeB?.();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test("what is fixed to the window is under a surface or not, and never passes", (t) => {
  const box = (left, top, width, height) => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  });
  const element = (rect, style = {}, parentElement = null) => ({
    style: {
      position: "static",
      transform: "none",
      overflowX: "visible",
      overflowY: "visible",
      ...style,
    },
    parentElement,
    getBoundingClientRect: () => rect,
    closest: () => null,
    checkVisibility: () => true,
  });
  const area = box(300, 400, 56, 56);
  const elsewhere = box(300, 700, 56, 40);
  const bar = element(box(0, 690, 390, 60), { position: "fixed" });
  let controls = [];
  const globals = {
    getComputedStyle: (item) => item.style,
    NodeFilter: { SHOW_TEXT: 4 },
    document: {
      body: element(box(0, 0, 390, 844)),
      createTreeWalker: () => ({ nextNode: () => null }),
      createRange: () => ({}),
      querySelectorAll: () => controls,
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() =>
      before
        ? Object.defineProperty(globalThis, key, before)
        : delete globalThis[key],
    );
  }
  const cover = (...items) => {
    controls = items;
    const [{ over, passing }] = coverOf([area], 390);
    return { over, passing };
  };
  const still = { over: false, passing: false };
  assert.deepEqual(cover(element(elsewhere)), { over: false, passing: true });
  assert.deepEqual(cover(element(elsewhere, { position: "fixed" })), still);
  assert.deepEqual(cover(element(elsewhere, {}, bar)), still, "in a fixed bar");
  assert.deepEqual(
    cover(element(elsewhere, { position: "absolute" }, bar)),
    still,
  );
  assert.deepEqual(
    cover(element(area, { position: "fixed" })),
    { over: true, passing: false },
    "under the surface for good",
  );
});

test("late panel cleanup cannot release a newer plugin's panel", () => {
  const a = {},
    b = {},
    c = {};
  let aClosed = 0,
    bClosed = 0;
  const releaseA = claimFloatingPanel(a, () => aClosed++);
  const releaseB = claimFloatingPanel(b, () => bClosed++);
  assert.equal(aClosed, 1);
  releaseA();
  const releaseC = claimFloatingPanel(c, () => {});
  assert.equal(bClosed, 1);
  releaseB();
  releaseC();
});
