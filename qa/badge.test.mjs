// The work badge plugin: option defaults, looks, settings and the small
// badge's placement. Its motion is in badge-lanyard.test.mjs; the 3D scene
// itself is checked in a browser (see docs).
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  COMPACT,
  FOOTPRINT,
  NARROW,
  findSpot,
  footprintFor,
  noticeAbove,
} from "../src/plugins/badge/placement.ts";
import { badgeCopy } from "../src/plugins/badge/copy.ts";
import { LOOKS } from "../src/plugins/badge/lanyard/looks.ts";
import {
  badgeSettings,
  cardDefaults,
} from "../src/plugins/badge/settings.ts";
import { inSiteColors, showsTrigger } from "../src/plugins/badge/site.ts";

const root = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(
  await fs.readFile(path.join(root, "src/plugins/badge/manifest.json"), "utf8"),
);
const schema = manifest.optionsSchema.properties;

test("card defaults in code match the manifest's card schema", () => {
  const item = schema.cards.items.properties;
  for (const [key, value] of Object.entries(cardDefaults))
    assert.equal(item[key].default, value, key);
  assert.equal(item.cardColor.default, undefined, "cardColor follows the theme");
});

test("no options give the source's single plain card and every default", () => {
  const settings = badgeSettings({});
  assert.equal(settings.scene.cards.length, 1);
  assert.deepEqual(settings.scene.cards[0], {
    ...cardDefaults,
    finish: LOOKS.studio.finish,
    cardColor: LOOKS.studio.paper.light,
  });
  for (const [key, property] of Object.entries(schema))
    if (
      !["cards", "trigger", "backdrop", "label", "copy", "look", "colors"].includes(key) &&
      "default" in property
    )
      assert.deepEqual(settings.scene[key], property.default, key);
  assert.equal(settings.trigger.show, "home");
});

test("a card's colour follows its theme unless set", () => {
  const { cards } = badgeSettings({
    cards: [{ theme: "dark" }, { theme: "dark", cardColor: "#203040" }],
  }).scene;
  assert.equal(cards[0].cardColor, LOOKS.studio.paper.dark);
  assert.equal(cards[1].cardColor, "#203040");
});

test("authored options win over defaults without leaking between blocks", () => {
  const settings = badgeSettings({
    strapStyle: "single",
    hardware: "ring",
    trigger: { side: "left" },
    backdrop: { opacity: 0.5 },
  });
  assert.equal(settings.scene.strapStyle, "single");
  assert.equal(settings.scene.hardware, "ring");
  assert.equal(settings.trigger.side, "left");
  assert.equal(settings.trigger.show, "home");
  assert.equal(settings.backdrop.opacity, 0.5);
  assert.equal(settings.backdrop.blur, LOOKS.studio.backdrop.blur);
  assert.equal("trigger" in settings.scene, false);
});

test("every look in code is offered, and is complete", () => {
  assert.deepEqual(Object.keys(LOOKS), schema.look.enum);
  const parts = Object.keys(LOOKS.studio);
  for (const [name, look] of Object.entries(LOOKS)) {
    assert.deepEqual(Object.keys(look), parts, name);
    for (const [key, value] of Object.entries(look)) {
      if (key === "backdrop") {
        assert.match(value.color, /^#[0-9a-f]{6}$/, name);
        continue;
      }
      if (key === "paper") {
        for (const theme of ["light", "dark"]) assert.match(value[theme], /^#[0-9a-f]{6}$/, name);
        continue;
      }
      const property = key === "finish" ? schema.cards.items.properties.finish : schema[key];
      assert.ok(property, `${key} can be set by the author`);
      assert.equal("default" in property, false, `${key} is the look's to decide`);
      if (property.enum) assert.ok(property.enum.includes(value), `${name}: ${key}`);
      if (typeof value === "number")
        assert.ok(value >= property.minimum && value <= property.maximum, `${name}: ${key}`);
    }
  }
});

test("a look fills what the author leaves open and nothing else", () => {
  const settings = badgeSettings({
    look: "noir",
    metal: "rose",
    cards: [{ title: "One" }, { title: "Two", finish: "clear" }],
    backdrop: { blur: 2 },
  });
  assert.equal(settings.scene.metal, "rose");
  assert.equal(settings.scene.strapMaterial, LOOKS.noir.strapMaterial);
  assert.deepEqual(
    settings.scene.cards.map((card) => card.finish),
    [LOOKS.noir.finish, "clear"],
  );
  assert.deepEqual(settings.backdrop, { ...LOOKS.noir.backdrop, blur: 2 });
});

test("a badge in the site's colours takes the template's, never the author's", () => {
  const site = { accent: "#112233", text: "#445566", surface: "#778899" };
  const authored = badgeSettings({ colors: "site", strapColor: "#abcdef" });
  const settings = inSiteColors(authored, site);
  assert.equal(settings.scene.strapColor, "#abcdef");
  assert.equal(settings.scene.outlineColor, site.text);
  assert.equal(settings.backdrop.color, site.surface);
  assert.equal(settings.backdrop.blur, LOOKS.studio.backdrop.blur);
  const own = badgeSettings({
    colors: "site",
    outlineColor: "#010203",
    backdrop: { color: "#040506" },
  });
  assert.equal(inSiteColors(own, site).scene.outlineColor, "#010203");
  assert.equal(inSiteColors(own, site).scene.strapColor, site.accent);
  assert.equal(inSiteColors(own, site).backdrop.color, "#040506");
  assert.equal(inSiteColors(authored, null), authored, "unreadable colours keep the look");
  const plain = badgeSettings({});
  assert.equal(inSiteColors(plain, site), plain, "only when asked");
});

test("the wording follows the locale, the number of cards and the author", () => {
  const one = badgeCopy("it-IT");
  const two = badgeCopy("it-IT", {}, [{ alt: "Ada" }, { alt: "Bo" }]);
  assert.notEqual(one.hint, two.hint);
  assert.equal(two.cards, "Ada. Bo", "screen readers hear the cards");
  assert.notEqual(two.hint, badgeCopy("zh-CN", {}, [{}, {}]).hint);
  const own = badgeCopy("en", { hint: "Play!" }, [{}, {}]);
  assert.equal(own.hint, "Play!");
  assert.equal(own.hintStill, "Play!");
  assert.equal(own.close, badgeCopy("en").close);
});

test("the small badge shows on the pages its option names", () => {
  assert.equal(showsTrigger("home", "/"), true);
  assert.equal(showsTrigger("home", "/blogs"), false);
  assert.equal(showsTrigger("all", "/blogs"), true);
  assert.equal(showsTrigger("none", "/"), false);
});

test("phones use the compact footprint, which fits beside a header pill", () => {
  assert.equal(footprintFor(1440), FOOTPRINT);
  const compact = footprintFor(390);
  assert.ok(compact.half < FOOTPRINT.half);
  assert.equal(compact.half, FOOTPRINT.half * COMPACT.scale);
  // A 390 px phone: a header pill from 80 to 310 px across (with the usual
  // margin) and the hero's photo from 150 px down, as on the classic home.
  const pill = { left: 68, right: 322, top: 8, bottom: 80 };
  const photo = { left: 40, right: 360, top: 150, bottom: 500 };
  const viewport = { width: 390, height: 844 };
  assert.equal(findSpot([pill, photo], viewport, "right", 0, FOOTPRINT), null);
  const spot = findSpot([pill, photo], viewport, "right", 0, compact);
  assert.ok(spot, "the compact badge finds room");
  const centre = viewport.width - spot.inset;
  assert.ok(centre - compact.half >= pill.right, "clear of the pill");
});

test("the narrowest phones still have room beside the header pill", () => {
  // A 360 px phone on the classic home: the pill is 65 to 295 px across and
  // the hero's photo starts 143 px down; both with their usual margins.
  const pill = { left: 53, right: 307, top: 0, bottom: 83 };
  const photo = { left: 30, right: 344, top: 131, bottom: 486 };
  const viewport = { width: 360, height: 740 };
  const narrow = footprintFor(viewport.width);
  assert.equal(narrow.half, FOOTPRINT.half * NARROW.scale);
  assert.equal(
    findSpot([pill, photo], viewport, "right", 0, footprintFor(390)),
    null,
    "the size of wider phones does not fit",
  );
  const spot = findSpot([pill, photo], viewport, "right", 0, narrow);
  assert.ok(spot, "the narrow badge finds room");
  const centre = viewport.width - spot.inset;
  assert.ok(centre - narrow.half >= pill.right, "clear of the pill");
  assert.ok(spot.hang + narrow.height <= photo.top, "clear of the photo");
  assert.ok(centre + 29 * NARROW.scale <= viewport.width, "all of it on screen");
});

test("phones have room beside the widest header pill", () => {
  // Classic's pill as measured with the weather at -12°, before margins; the
  // hero's photo starts 143 px down.
  for (const [width, right] of [
    [360, 300.2],
    [375, 307.7],
    [390, 315.2],
  ]) {
    const footprint = footprintFor(width);
    const { gap } = footprint;
    const pill = {
      left: width - right - gap,
      right: right + gap,
      top: 0,
      bottom: 72 + gap,
    };
    const photo = { left: 26, right: width, top: 143 - gap, bottom: 486 };
    const viewport = { width, height: 740 };
    const spot = findSpot([pill, photo], viewport, "right", 0, footprint);
    assert.ok(spot, `${width} px: the badge finds room`);
    const spare = width - spot.inset - footprint.half - pill.right;
    assert.ok(spare >= 2, `${width} px: only ${spare.toFixed(1)} px to spare`);
  }
});

test("only passing notices above the badge may cover it", (t) => {
  // Just enough of an element for the check: its style, parent and contents.
  const body = { parentElement: null };
  const element = (style, { is = "", holds = "", parent = body } = {}) => ({
    style: { position: "static", zIndex: "auto", ...style },
    parentElement: parent,
    matches: (selector) => selector.split(", ").includes(is),
    querySelector: (selector) =>
      selector.split(", ").includes(holds) ? {} : null,
  });
  const before = [globalThis.document, globalThis.getComputedStyle];
  globalThis.document = { body };
  globalThis.getComputedStyle = (target) => target.style;
  t.after(() => {
    [globalThis.document, globalThis.getComputedStyle] = before;
  });
  const covers = noticeAbove(18000);
  const fixed = (zIndex) => ({ position: "fixed", zIndex: String(zIndex) });
  const greeting = element(fixed(19000));
  assert.equal(covers(greeting), true, "the greeting");
  assert.equal(covers(element({}, { parent: greeting })), true, "its text");
  assert.equal(covers(element({})), false, "the page's own content");
  assert.equal(covers(element(fixed(100))), false, "a notice below the badge");
  assert.equal(covers(element({ position: "fixed" })), false, "no layer");
  for (const is of ["nav", "header", "button", "[role=navigation]"])
    assert.equal(covers(element(fixed(20000), { is })), false, is);
  for (const holds of ["nav", "a", "button"])
    assert.equal(covers(element(fixed(20000), { holds })), false, holds);
});

test("the stylesheet draws the small badge at the sizes placement assumes", async () => {
  const css = await fs.readFile(
    path.join(root, "src/plugins/badge/trigger.module.css"),
    "utf8",
  );
  for (const { below, scale } of [COMPACT, NARROW])
    assert.match(
      css,
      new RegExp(
        `@media \\(max-width: ${below}px\\) \\{\\s*\\.root \\{\\s*--badge-scale: ${scale};`,
      ),
    );
  assert.ok(css.indexOf(`${COMPACT.below}px`) < css.indexOf(`${NARROW.below}px`), "the narrower rule wins");
});
