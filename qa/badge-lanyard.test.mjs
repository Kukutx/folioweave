// How the work badge's lanyard moves: the simulation runs here as in the
// browser, without drawing, through what visitors do to it.
import assert from "node:assert/strict";
import test from "node:test";
import { createLanyard, turned } from "../src/plugins/badge/lanyard/physics.ts";

const PLAY = 0.0175;
const shape = (changes = {}) => ({
  bands: 2,
  anchor: [0, 2.9, 0],
  spread: 0.5,
  drop: 2.2,
  mouth: 0.59,
  hook: 0.445,
  play: PLAY,
  width: 0.234,
  ply: 0.022,
  card: { width: 1.6, height: 2.125, thickness: 0.03, hole: 0.102 },
  cards: 2,
  pitch: 0.042,
  fan: 0.08,
  ...changes,
});
const feel = (changes = {}) => ({
  gravity: 1,
  stretch: 0.115,
  damping: 0.5,
  breeze: 0,
  ...changes,
});

const place = (body, x, y, z) => {
  const out = turned(new Float64Array(3), body.spin.turn, Float64Array.of(x, y, z));
  return out.map((value, k) => value + body.at[k]);
};
const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How far a card's hole is from its place on the hook. */
const offHook = (lanyard, s, card) => {
  const slot = ((s.cards - 1) / 2 - lanyard.order[card]) * s.pitch;
  return between(
    place(lanyard.cards[card], 0, s.card.height / 2 - s.card.hole, 0),
    place(lanyard.clasp, 0, -s.hook, slot),
  );
};
const facing = (body) => {
  const front = turned(new Float64Array(3), body.spin.turn, Float64Array.of(0, 0, 1));
  return Math.atan2(front[0], front[2]);
};
const leaning = (body) => {
  const up = turned(new Float64Array(3), body.spin.turn, Float64Array.of(0, 1, 0));
  return Math.atan2(-up[0], up[1]);
};

/** Points all along a card's edge. */
const EDGE = Array.from({ length: 21 }, (_, i) => i / 10 - 1).flatMap((at) => [
  [at, -1],
  [at, 1],
  [-1, at],
  [1, at],
]);

/** How deep the edge of one card has gone through the other, where they
 * overlap: nothing for cards in their order on the hook. */
const through = (lanyard, s) => {
  const { width, height } = s.card;
  let worst = 0;
  lanyard.cards.forEach((front, i) =>
    lanyard.cards.forEach((back, j) => {
      if (lanyard.order[i] >= lanyard.order[j]) return;
      for (const [one, other, way] of [[front, back, 1], [back, front, -1]])
        for (const [x, y] of EDGE) {
          const corner = place(one, (x * width) / 2, (y * height) / 2, 0);
          const from = corner.map((value, k) => value - other.at[k]);
          const at = turned(new Float64Array(3), other.spin.turn, from, -1);
          if (Math.abs(at[0]) < width / 2 && Math.abs(at[1]) < height / 2)
            worst = Math.max(worst, -at[2] * way);
        }
    }),
  );
  return worst;
};

/** Run frames of a sixtieth, looking after each. */
const run = (lanyard, frames, look = () => {}, seconds = 1 / 60) => {
  for (let frame = 0; frame < frames; frame++) {
    lanyard.step(seconds);
    look(frame);
  }
};
const holdsTogether = (lanyard, s, what, room = 0.03) => () => {
  for (let card = 0; card < s.cards; card++) {
    const away = offHook(lanyard, s, card);
    assert.ok(away <= room, `${what}: card ${card} is ${away.toFixed(3)} off its hook`);
  }
};

for (const entrance of ["none", "top", "left", "right"])
  test(`cards stay on the hook as they come in (${entrance})`, () => {
    const s = shape();
    const lanyard = createLanyard(s, feel(), entrance);
    run(lanyard, 300, holdsTogether(lanyard, s, entrance));
  });

/** Take a card below its middle, sweep it by [dx, dy] and let go. */
const toss = (lanyard, [dx, dy], card = lanyard.cards[0], frames = 8) => {
  const [x, y] = card.at;
  lanyard.grab(card, x, y - 0.6, 0);
  for (let i = 1; i <= frames; i++) {
    lanyard.drag(x + (dx * i) / frames, y - 0.6 + (dy * i) / frames, 0.32);
    lanyard.step(1 / 60);
  }
  lanyard.release();
};

test("every card stays on the hook through a hard pull and a throw", () => {
  for (const cards of [1, 2, 6]) {
    const s = shape({ cards });
    for (const way of [[2, 1], [-3, 1.6], [0, 2.4], [3.4, 2.6], [-1, -3]]) {
      const lanyard = createLanyard(s, feel());
      run(lanyard, 60);
      toss(lanyard, way);
      const what = `${cards} cards thrown ${way}`;
      let highest = -Infinity;
      run(lanyard, 240, () => {
        holdsTogether(lanyard, s, what)();
        highest = Math.max(highest, ...lanyard.cards.map((body) => body.at[1]));
      });
      assert.ok(highest < s.anchor[1], `${what}: they left over the top`);
      assert.ok(lanyard.stir < 40, `${what}: still wild after four seconds`);
    }
  }
});

test("any number of cards hangs straight, faces the viewer and stops", () => {
  for (const cards of [1, 2, 3, 6]) {
    const s = shape({ cards });
    const lanyard = createLanyard(s, feel(), "top");
    // Screens differ, and no two frames take equally long.
    for (let i = 0; i < 144 * 14; i++) lanyard.step((1 + 0.3 * Math.sin(i * 1.7)) / 144);
    const [front, ...behind] = lanyard.cards;
    assert.ok(Math.abs(facing(front)) < 0.03, "the front card faces the viewer");
    assert.ok(Math.abs(leaning(front)) < 0.03, "and hangs straight");
    for (const back of behind)
      assert.ok(Math.abs(leaning(back)) > 0.03, "those behind lean, so they show");
    assert.ok(Math.abs(lanyard.sleeve.at[0]) < 0.03, "under the middle of the strap");
    assert.ok(lanyard.calm > 0.8, `${cards} cards: nothing is left to draw`);
  }
});

test("however strong the gravity, also when it changes, the cards stop", () => {
  for (const gravity of [0.3, 1.5, 3]) {
    const s = shape();
    const lanyard = createLanyard(s, feel(), "top");
    lanyard.feel = feel({ gravity });
    lanyard.reshape(s);
    run(lanyard, 60 * 12);
    assert.ok(lanyard.calm > 0.8, `gravity ${gravity}: nothing is left to draw`);
  }
});

test("a card pulled forward does not pass through the one before it", () => {
  const s = shape();
  const lanyard = createLanyard(s, feel());
  run(lanyard, 60);
  const back = lanyard.cards[1];
  const [x, y] = back.at;
  lanyard.grab(back, x, y - 0.8, back.at[2]);
  run(lanyard, 60, (frame) => {
    lanyard.drag(x, y - 0.8, 0.5 * Math.min(1, frame / 20));
    const deep = through(lanyard, s);
    assert.ok(deep < 0.05, `frame ${frame}: ${deep.toFixed(3)} through`);
  });
  assert.ok(lanyard.cards[0].at[2] > 0.1, "it takes the front card along");
});

test("flipping turns the cards about the swivel, not the strap", () => {
  const s = shape();
  const lanyard = createLanyard(s, feel());
  run(lanyard, 30);
  let twisted = 0;
  const watch = () => {
    holdsTogether(lanyard, s, "flipping")();
    twisted = Math.max(twisted, Math.abs(facing(lanyard.sleeve)));
  };
  lanyard.flip(1);
  run(lanyard, 180, watch);
  assert.ok(Math.PI - Math.abs(facing(lanyard.cards[0])) < 0.1, "turned over");
  lanyard.flip(1);
  run(lanyard, 180, watch);
  assert.ok(Math.abs(facing(lanyard.cards[0])) < 0.1, "and back");
  assert.ok(twisted < 0.35, `the sleeve turned ${twisted.toFixed(2)} with them`);
});

test("the two bands lie one over the other where they meet", () => {
  const s = shape();
  const lanyard = createLanyard(s, feel(), "left");
  run(lanyard, 400, (frame) => {
    if (frame < 60) return;
    const [front, back] = lanyard.bands;
    const a = front[front.length - 2].at;
    const b = back[back.length - 2].at;
    const gap = between(a, b);
    assert.ok(gap > s.ply * 0.6 && gap < s.ply * 2, `${gap.toFixed(4)} apart at the sleeve`);
  });
});

test("a strap stretches a little under a pull and never tears", () => {
  const s = shape();
  const lanyard = createLanyard(s, feel({ stretch: 0.2 }));
  const length = () =>
    lanyard.bands[0].slice(1).reduce((sum, { at }, i) => sum + between(at, lanyard.bands[0][i].at), 0);
  const slack = length();
  const card = lanyard.cards[0];
  lanyard.grab(card, 0, card.at[1], 0);
  lanyard.drag(0, card.at[1] - 40, 0);
  run(lanyard, 60, () => assert.ok(length() < slack * 1.45, "no more than cloth gives"));
});

test("bringing a card forward puts it first and moves the others back", () => {
  const s = shape({ cards: 3 });
  const lanyard = createLanyard(s, feel());
  run(lanyard, 30);
  lanyard.raise(2);
  let apart = 0;
  run(lanyard, 240, (frame) => {
    if (lanyard.order[2] && lanyard.order[0] === 0)
      apart = leaning(lanyard.cards[0]) - leaning(lanyard.cards[2]);
    holdsTogether(lanyard, s, "changing places", 0.08)();
    const deep = through(lanyard, s);
    assert.ok(deep < 0.05, `frame ${frame}: a card is ${deep.toFixed(3)} through another`);
  });
  assert.ok(Math.abs(apart) > 0.9, `they swing apart first (${apart.toFixed(2)})`);
  assert.deepEqual([...lanyard.order], [1, 2, 0]);
  const depth = lanyard.cards.map((body) => body.at[2]);
  assert.ok(depth[2] > depth[0] && depth[0] > depth[1], "front to back as listed");
});

test("the motion is the same at any frame rate", () => {
  const ends = [30, 60, 144].map((rate) => {
    const lanyard = createLanyard(shape(), feel(), "left");
    run(lanyard, rate * 1, undefined, 1 / rate);
    return lanyard.cards[0].at;
  });
  for (const end of ends.slice(1))
    assert.ok(between(end, ends[0]) < 0.12, `${between(end, ends[0]).toFixed(3)} apart after a second`);
});

test("a slow frame, no gravity and a strong breeze break nothing", () => {
  for (const [changes, seconds] of [
    [{}, 0.5],
    [{ gravity: 0 }, 1 / 60],
    [{ gravity: 3, damping: 0, breeze: 1 }, 1 / 60],
    [{ stretch: 0, damping: 1 }, 1 / 20],
  ]) {
    const s = shape();
    const lanyard = createLanyard(s, feel(changes), "right");
    run(lanyard, 200, () => {
      for (const body of lanyard.cards)
        assert.ok(body.at.every((value) => Math.abs(value) < 8), JSON.stringify(changes));
    }, seconds);
  }
});

test("cards held aside lie on one another and clear of the hook", () => {
  const s = shape();
  for (const flipped of [false, true])
    for (const [dx, dy] of [[1, 0.57], [-1, 0.57], [0.4, 1.1], [-0.5, 1]])
      for (const [gx, gy] of [[0, -0.6], [0.5, -0.7], [-0.5, 0.3]]) {
        const lanyard = createLanyard(s, feel());
        run(lanyard, 60);
        if (flipped) {
          lanyard.flip(1);
          run(lanyard, 150);
        }
        const card = lanyard.cards[flipped ? 1 : 0];
        const [x, y, z] = place(card, flipped ? -gx : gx, gy, 0);
        const what = `${flipped ? "back" : "front"} held at ${gx} ${gy}, moved ${dx} ${dy}`;
        lanyard.grab(card, x, y, z);
        run(lanyard, 80, (frame) => {
          const far = Math.min(1, frame / 14);
          lanyard.drag(x + dx * far, y + dy * far, z + 0.32 * far);
          const deep = through(lanyard, s);
          assert.ok(deep < 0.012, `${what}: ${deep.toFixed(3)} through at frame ${frame}`);
          // The further round the hook, the flatter against it.
          const up = turned(new Float64Array(3), lanyard.clasp.spin.turn, Float64Array.of(0, 1, 0));
          const own = turned(new Float64Array(3), card.spin.turn, up, -1);
          const swung = Math.abs(Math.atan2(own[0], own[1]));
          const normal = turned(new Float64Array(3), card.spin.turn, Float64Array.of(0, 0, 1));
          const ahead = turned(new Float64Array(3), lanyard.clasp.spin.turn, Float64Array.of(0, 0, 1));
          const tilt = Math.acos(Math.min(1, Math.abs(normal[0] * ahead[0] + normal[1] * ahead[1] + normal[2] * ahead[2])));
          if (swung > 0.6) assert.ok(tilt < 0.14, `${what}: tilted ${tilt.toFixed(2)} into the hook`);
        });
      }
});

test("extreme settings swing and settle too", () => {
  const thick = { card: { ...shape().card, thickness: 0.12 }, pitch: 0.132 };
  const cases = [
    // Six thick cards on a long hook under a short strap, in heavy air.
    [{ cards: 6, ...thick, drop: 0.3, spread: 0, mouth: 0.2, hook: 0.9, ply: 0.14 }, { gravity: 3, damping: 1 }],
    [{ cards: 6, ...thick, drop: 0.3, spread: 0, mouth: 0.2, hook: 0.9, ply: 0.01 }, { gravity: 3, stretch: 0.2 }],
    // Broad, thick bands without any weight on them.
    [{ cards: 1, drop: 0.74, spread: 0.17, width: 0.8, ply: 0.245 }, { gravity: 0 }],
    [{ cards: 3, spread: 2.2, width: 0.8, ply: 0.245 }, { gravity: 0, stretch: 0.2 }],
  ];
  for (const [changes, feels] of cases) {
    const s = shape(changes);
    for (const way of [[3, 2], [-2, 1], [1, 3]]) {
      const lanyard = createLanyard(s, feel(feels));
      run(lanyard, 60);
      toss(lanyard, way);
      const what = `${JSON.stringify(changes)} thrown ${way}`;
      run(lanyard, 300, holdsTogether(lanyard, s, what));
      assert.ok(lanyard.stir < 10, `${what}: ${lanyard.stir.toFixed(1)} after five seconds`);
    }
  }
});

test("a page that was away for a while carries on, and a fault starts over", () => {
  const one = createLanyard(shape(), feel(), "left");
  const other = createLanyard(shape(), feel(), "left");
  one.step(30);
  other.step(1 / 20);
  assert.deepEqual([...one.cards[0].at], [...other.cards[0].at], "no more than one slow frame");
  one.cards[1].velocity[0] = NaN;
  run(one, 2);
  for (const body of one.cards) assert.ok(body.at.every(Number.isFinite));
});
