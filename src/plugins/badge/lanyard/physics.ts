/*
 * The lanyard's motion, without any drawing: a strap of one or two bands, the
 * sleeve they meet in, a clasp that swivels under it and the cards whose
 * holes hang on the clasp's hook.
 *
 * Every part is its own body. A joint moves the bodies it holds until it is
 * satisfied, weighed by their mass and inertia, in many short sub-steps
 * (extended position based dynamics), which keeps hanging, throwing and
 * stretching stable at any frame rate. Lengths are in scene units: a card is
 * about 2 units tall. Plain numbers only, so it also runs in Node's tests.
 */

export type Vec = Float64Array;

/** A rigid body, or a point of the strap when its `spin` is null. */
export type Body = {
  at: Vec;
  before: Vec;
  velocity: Vec;
  /** Inverse mass. */
  light: number;
  spin: Spin | null;
};

type Spin = {
  /** Orientation, a unit quaternion x y z w. */
  turn: Vec;
  before: Vec;
  rate: Vec;
  /** Inverse moments of inertia about the body's own axes. */
  light: Vec;
};

type Solid = Body & { spin: Spin };

export type Feel = {
  gravity: number;
  /** How far a hard pull stretches the strap, as a share of its length. */
  stretch: number;
  /** 0 swings for long, 1 settles at once. */
  damping: number;
  breeze: number;
};

export type CardShape = {
  width: number;
  height: number;
  thickness: number;
  /** The hole's centre, below the top edge. */
  hole: number;
};

export type Shape = {
  /** One band, or two that meet in the sleeve. */
  bands: 1 | 2;
  /** The middle of the strap's ends, above the view. */
  anchor: readonly [number, number, number];
  /** Half the distance between the two ends. */
  spread: number;
  /** From the ends' height down to the sleeve's mouth, at rest. */
  drop: number;
  /** The sleeve's mouth above the swivel, and the hook below it. */
  mouth: number;
  hook: number;
  /** How much larger the hole is than the wire through it. */
  play: number;
  /** Width and thickness of a band. */
  width: number;
  ply: number;
  card: CardShape;
  cards: number;
  /** From one card's middle to the next one's, along the hook. */
  pitch: number;
  /** How far a card behind leans at rest, so it shows (radians). */
  fan: number;
};

export type Entrance = "none" | "top" | "left" | "right";

type Grab = {
  body: Body;
  arm: Vec;
  from: Vec;
  target: Vec;
};

/** Points along one band, its ends included. */
export const POINTS = 15;
const STEP = 1 / 960;
/** The slowest frame that is still followed in real time. */
const LONGEST_FRAME = 1 / 20;
const POINT_MASS = 0.035;
const SLEEVE_MASS = 0.22;
const CLASP_MASS = 0.2;
/** The hardest a hand pulls, in weights of all that hangs. */
const HAND = 5;
/** A card can turn this far about the hook before it takes the clasp along. */
const CARD_REACH = 0.9;
/** Play of the clasp under the sleeve and of a card on the wire (radians). */
const CLASP_REACH = 0.5;
const CARD_TILT = 0.15;
/** Seconds until cards that change places have swung apart. */
const SWAP_AFTER = 0.23;
/** Seconds the wire brakes them once they have. */
const SETTLE = 0.5;
/** The fastest a card leaves the hand. */
const THROW = 15;
/** Seconds the strap's ends take to come down when it drops in. */
const DROP_TIME = 0.62;

const vec = (x = 0, y = 0, z = 0): Vec => Float64Array.of(x, y, z);
const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

const set = (out: Vec, x: number, y: number, z: number) => {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
};
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (out: Vec, a: Vec, b: Vec) =>
  set(
    out,
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  );

/** `v` turned by the quaternion `q`, or back with `way` -1. */
export const turned = (out: Vec, q: Vec, v: Vec, way: 1 | -1 = 1) => {
  const x = q[0] * way;
  const y = q[1] * way;
  const z = q[2] * way;
  const w = q[3];
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return set(
    out,
    v[0] + w * tx + y * tz - z * ty,
    v[1] + w * ty + z * tx - x * tz,
    v[2] + w * tz + x * ty - y * tx,
  );
};

const Y = vec(0, 1, 0);
const Z = vec(0, 0, 1);

/** Turn `q` by the small rotation `r` (axis times angle, in the world). */
const twist = (q: Vec, rx: number, ry: number, rz: number) => {
  const [x, y, z, w] = q;
  q[0] = x + 0.5 * (rx * w + ry * z - rz * y);
  q[1] = y + 0.5 * (ry * w + rz * x - rx * z);
  q[2] = z + 0.5 * (rz * w + rx * y - ry * x);
  q[3] = w - 0.5 * (rx * x + ry * y + rz * z);
  const size = 1 / Math.hypot(q[0], q[1], q[2], q[3]);
  q[0] *= size;
  q[1] *= size;
  q[2] *= size;
  q[3] *= size;
};

const inner = vec();
/** The world's inverse inertia of `spin` times `v`. */
const eased = (out: Vec, spin: Spin, v: Vec) => {
  turned(inner, spin.turn, v, -1);
  inner[0] *= spin.light[0];
  inner[1] *= spin.light[1];
  inner[2] *= spin.light[2];
  return turned(out, spin.turn, inner);
};

const leverage = vec();
const response = vec();
/** How readily a body gives way at `arm` along `along`. */
const yielding = (body: Body, arm: Vec, along: Vec) => {
  if (!body.spin) return body.light;
  cross(leverage, arm, along);
  return body.light + dot(leverage, eased(response, body.spin, leverage));
};

const push = (body: Body, arm: Vec, along: Vec, amount: number, still = false) => {
  const move = amount * body.light;
  for (let k = 0; k < 3; k++) {
    body.at[k] += along[k] * move;
    if (still) body.before[k] += along[k] * move;
  }
  if (!body.spin) return;
  cross(leverage, arm, along);
  eased(response, body.spin, leverage);
  const [x, y, z] = response;
  twist(body.spin.turn, x * amount, y * amount, z * amount);
  if (still) twist(body.spin.before, x * amount, y * amount, z * amount);
};

const point = (mass: number): Body => ({
  at: vec(),
  before: vec(),
  velocity: vec(),
  light: mass > 0 ? 1 / mass : 0,
  spin: null,
});

const solid = (mass: number, width: number, height: number, depth: number): Solid => ({
  ...point(mass),
  spin: {
    turn: Float64Array.of(0, 0, 0, 1),
    before: Float64Array.of(0, 0, 0, 1),
    rate: vec(),
    light: vec(
      12 / (mass * (height * height + depth * depth)),
      12 / (mass * (width * width + depth * depth)),
      12 / (mass * (width * width + height * height)),
    ),
  },
});

export type Lanyard = {
  readonly bands: readonly (readonly Body[])[];
  readonly sleeve: Solid;
  readonly clasp: Solid;
  /** Front to back on the hook, as `order` lists them. */
  readonly cards: readonly Solid[];
  /** The place of each card on the hook, 0 at the front. */
  readonly order: readonly number[];
  /** How far the clasp has turned about the swivel (radians). */
  readonly turned: number;
  feel: Feel;
  reshape: (shape: Shape, enter?: Entrance) => void;
  step: (seconds: number) => void;
  /** Turn the cards over, one way or the other. */
  flip: (way: 1 | -1) => void;
  /** Bring a card to the front of the hook. */
  raise: (card: number) => void;
  grab: (body: Body, x: number, y: number, z: number) => void;
  drag: (x: number, y: number, z: number) => void;
  release: () => void;
  readonly held: Body | null;
  /** Air moved past the point x y with the velocity vx vy. */
  fan: (x: number, y: number, z: number, vx: number, vy: number) => void;
  /** Seconds since anything last moved noticeably. */
  readonly calm: number;
  /** How much moves now: about 1 for a lively swing, 0 at rest. */
  readonly stir: number;
};

export function createLanyard(first: Shape, feel: Feel, enter: Entrance = "none"): Lanyard {
  let shape = first;
  let bands: Body[][] = [];
  let sleeve = solid(SLEEVE_MASS, 1, 1, 1);
  let clasp = solid(CLASP_MASS, 1, 1, 1);
  let cards: Solid[] = [];
  let order: number[] = [];
  /** Rest length of a segment of the strap. */
  let link = 0.1;
  let grab: Grab | null = null;
  let time = 0;
  let calm = 0;
  let load = 0;
  let stir = 0;
  let turns = 0;
  let turn = 0;
  let lastTurn = 0;
  let settled = 0;
  /** Where each body was drawn last. */
  const seen: Float64Array[] = [];
  let swap: { order: number[]; at: number } | null = null;
  /** Dropping in: how far above their place the strap's ends start and are. */
  let lift = 0;
  let lifted = 0;
  let since = 0;
  /** Time that has passed but is not followed yet, less than a step. */
  let owed = 0;

  const a = vec();
  const b = vec();
  const c = vec();
  const along = vec();
  const armA = vec();
  const armB = vec();
  const hookLine = vec();
  const upright = vec();
  const ahead = vec();

  /** The middle of the hook between the outermost cards. */
  const slot = (place: number) => ((cards.length - 1) / 2 - place) * shape.pitch;

  /** Pull two points of bodies together until they are at most `room` apart.
   * `give` is the joint's compliance, `most` the largest force. */
  const tie = (
    one: Body,
    armOne: Vec,
    two: Body | null,
    armTwo: Vec,
    x: number,
    y: number,
    z: number,
    room: number,
    give: number,
    most: number,
  ) => {
    // x y z: from the point on `one` to the point on `two`.
    const length = Math.hypot(x, y, z);
    const excess = length - room;
    if (excess <= 0 || length < 1e-12) return;
    set(along, x / length, y / length, z / length);
    const ease = yielding(one, armOne, along) + (two ? yielding(two, armTwo, along) : 0);
    if (ease + give <= 0) return;
    const amount = Math.min(excess / (ease + give), most);
    push(one, armOne, along, amount);
    if (two) push(two, armTwo, along, -amount);
  };

  const NO_ARM = vec();

  /** Hold the point `spotOne` of one body at `spotTwo` of another. */
  const joint = (
    one: Solid,
    spotOne: Vec,
    two: Body,
    spotTwo: Vec,
    room: number,
    give: number,
  ) => {
    turned(armA, one.spin.turn, spotOne);
    if (two.spin) turned(armB, two.spin.turn, spotTwo);
    else set(armB, 0, 0, 0);
    tie(
      one,
      armA,
      two,
      armB,
      two.at[0] + armB[0] - one.at[0] - armA[0],
      two.at[1] + armB[1] - one.at[1] - armA[1],
      two.at[2] + armB[2] - one.at[2] - armA[2],
      room,
      give,
      Infinity,
    );
  };

  const bend = vec();
  /** Turn two bodies towards each other about `axis` (unit) by `angle`. */
  const align = (one: Solid, two: Solid, axis: Vec, angle: number, give: number) => {
    const easeOne = dot(axis, eased(response, one.spin, axis));
    const easeTwo = dot(axis, eased(response, two.spin, axis));
    const amount = angle / (easeOne + easeTwo + give);
    eased(response, one.spin, axis);
    twist(one.spin.turn, response[0] * amount, response[1] * amount, response[2] * amount);
    eased(response, two.spin, axis);
    twist(two.spin.turn, -response[0] * amount, -response[1] * amount, -response[2] * amount);
  };

  /** Keep an axis of two bodies within `reach` radians of each other. */
  const cone = (one: Solid, two: Solid, axis: Vec, reach: number, give: number) => {
    turned(a, one.spin.turn, axis);
    turned(b, two.spin.turn, axis);
    cross(bend, a, b);
    const sine = Math.hypot(bend[0], bend[1], bend[2]);
    const angle = Math.atan2(sine, dot(a, b));
    if (angle <= reach || sine < 1e-9) return;
    align(one, two, set(bend, bend[0] / sine, bend[1] / sine, bend[2] / sine), angle - reach, give);
  };

  /** The angle of a body's face about `axis`, from the direction `from`. */
  const facing = (body: Solid, axis: Vec, from: Vec) => {
    const lean = dot(from, axis);
    set(b, from[0] - axis[0] * lean, from[1] - axis[1] * lean, from[2] - axis[2] * lean);
    turned(c, body.spin.turn, Z);
    cross(bend, b, c);
    return Math.atan2(dot(bend, axis), dot(b, c));
  };

  const nearest = (angle: number, to: number) =>
    angle + Math.round((to - angle) / (Math.PI * 2)) * Math.PI * 2;

  /** Add the turning force `amount` about `axis` over `h`. */
  const torque = (body: Solid, axis: Vec, amount: number, h: number) => {
    eased(response, body.spin, axis);
    const { rate } = body.spin;
    rate[0] += response[0] * amount * h;
    rate[1] += response[1] * amount * h;
    rate[2] += response[2] * amount * h;
  };

  /** Cards keep their place on the hook: neither passes through the other. */
  // Close enough together along the edges that no corner slips in between.
  const spots = [-1, -0.5, 0, 0.5, 1].flatMap((at) => [
    [at, -1],
    [at, 1],
    ...(Math.abs(at) < 1 ? [[-1, at], [1, at]] : []),
  ]);
  const gone = vec();
  const came = vec();
  /** How far the point of `body` at `arm` has moved in this step. */
  const moved = (out: Vec, body: Solid, arm: Vec) => {
    turned(out, body.spin.turn, arm, -1);
    turned(out, body.spin.before, out);
    return set(
      out,
      body.at[0] + arm[0] - body.before[0] - out[0],
      body.at[1] + arm[1] - body.before[1] - out[1],
      body.at[2] + arm[2] - body.before[2] - out[2],
    );
  };
  const part = (front: Solid, back: Solid) => {
    const { width, height } = shape.card;
    const need = shape.pitch * 0.94;
    turned(hookLine, clasp.spin.turn, Z);
    for (let side = 0; side < 2; side++) {
      // The points of one card against the plane of the other.
      const plate = side ? back : front;
      const other = side ? front : back;
      const way = side ? 1 : -1;
      for (const [sx, sy] of spots) {
        turned(armB, other.spin.turn, set(a, (sx * width) / 2, (sy * height) / 2, 0));
        turned(along, plate.spin.turn, Z);
        if (dot(along, hookLine) < 0) set(along, -along[0], -along[1], -along[2]);
        const dx = other.at[0] + armB[0] - plate.at[0];
        const dy = other.at[1] + armB[1] - plate.at[1];
        const dz = other.at[2] + armB[2] - plate.at[2];
        const away = (dx * along[0] + dy * along[1] + dz * along[2]) * way;
        if (away >= need || away < -shape.pitch * 6) continue;
        turned(a, plate.spin.turn, set(b, dx, dy, dz), -1);
        if (Math.abs(a[0]) > width / 2 || Math.abs(a[1]) > height / 2) continue;
        set(armA, dx, dy, dz);
        const ease = yielding(plate, armA, along) + yielding(other, armB, along);
        // Two cards that meet stop, and that is all: only the way they came
        // closer in this step is taken back as movement.
        moved(gone, other, armB);
        moved(came, plate, armA);
        const closer = -way * (dot(gone, along) - dot(came, along));
        const met = clamp(closer, 0, need - away);
        if (met > 0) {
          push(plate, armA, along, (-met / ease) * way);
          push(other, armB, along, (met / ease) * way);
        }
        // Where they already overlap they slide apart without gaining speed.
        const slide = Math.min(need - away - met, 0.0012);
        if (slide > 0) {
          push(plate, armA, along, (-slide / ease) * way, true);
          push(other, armB, along, (slide / ease) * way, true);
        }
      }
    }
  };

  const top = vec();
  const eye = vec();
  /** The clasp under the sleeve, and every card's hole round the wire. */
  const hang = () => {
    joint(clasp, NO_ARM, sleeve, NO_ARM, 0, 0);
    cards.forEach((card, index) =>
      joint(
        card,
        set(top, 0, shape.card.height / 2 - shape.card.hole, 0),
        clasp,
        set(eye, 0, -shape.hook, slot(order[index])),
        shape.play,
        0,
      ),
    );
  };

  const weigh = () => 1 / sleeve.light + 1 / clasp.light + cards.length;

  const stepOnce = (h: number) => {
    const { gravity, damping, breeze, stretch } = lanyard.feel;
    const g = 40 * gravity;
    const settle = clamp(damping, 0, 1);
    const weight = weigh() * Math.max(g, 20);
    const solids = [sleeve, clasp, ...cards];
    const squared = 1 / (h * h);

    // Slow air: every part feels it a little later than the one before.
    const wind = (late: number) =>
      breeze * (Math.sin(time * 0.9 + late) + 0.6 * Math.sin(time * 0.53 + late * 1.7 + 1));

    for (const band of bands)
      for (let i = 1; i < band.length; i++) {
        const { at, before, velocity } = band[i];
        velocity[1] -= g * h;
        // The two bands of a loop lie open, as round a neck.
        if (bands.length > 1) velocity[0] += (band === bands[0] ? -1 : 1) * 5 * h;
        before.set(at);
        at[0] += velocity[0] * h;
        at[1] += velocity[1] * h;
        at[2] += velocity[2] * h;
      }

    turned(upright, clasp.spin.turn, Y);
    turned(ahead, sleeve.spin.turn, Z);
    const now = facing(clasp, upright, ahead);
    let moved = now - lastTurn;
    if (moved > Math.PI) moved -= Math.PI * 2;
    else if (moved < -Math.PI) moved += Math.PI * 2;
    turn += moved;
    lastTurn = now;

    solids.forEach((body, index) => {
      const { at, before, velocity, spin } = body;
      velocity[1] -= g * h;
      if (index > 1) {
        const card = index - 2;
        const place = order[card];
        // Hanging a little off its middle, a card behind leans and shows.
        if (place > 0.5 && shape.fan) {
          const lean = Math.sin(shape.fan * Math.ceil(place - 0.5));
          torque(body, turned(a, spin.turn, Z), -lean * g * 0.95 * (place % 2 > 0.5 ? -1 : 1), h);
        }
        if (breeze > 0) {
          torque(body, Z, wind(place * 2.6) * 2.2, h);
          torque(body, Y, wind(place * 1.3 + 4) * 0.5, h);
        }
        // The swivel turns the cards to face the viewer, or away once flipped.
        const angle = nearest(facing(body, upright, ahead), turn);
        torque(body, upright, 26 * clamp(turns - angle, -2.4, 2.4), h);
        const slow = dot(spin.rate, upright);
        torque(body, upright, -2.6 * slow, h);
      }
      before.set(at);
      at[0] += velocity[0] * h;
      at[1] += velocity[1] * h;
      at[2] += velocity[2] * h;
      spin.before.set(spin.turn);
      twist(spin.turn, spin.rate[0] * h, spin.rate[1] * h, spin.rate[2] * h);
    });

    // The strap: links that pull but never push, and fold only so far.
    const pull = (weight * HAND) / bands.length;
    const give = ((clamp(stretch, 0, 1) * link) / pull) * squared;
    for (const band of bands) {
      const last = band.length - 1;
      for (let i = 0; i < last; i++) {
        const one = band[i];
        const two = band[i + 1];
        tie(
          one,
          NO_ARM,
          two,
          NO_ARM,
          two.at[0] - one.at[0],
          two.at[1] - one.at[1],
          two.at[2] - one.at[2],
          link,
          give,
          Infinity,
        );
      }
      for (let i = 0; i < last - 1; i++) {
        const one = band[i];
        const two = band[i + 2];
        const x = two.at[0] - one.at[0];
        const y = two.at[1] - one.at[1];
        const z = two.at[2] - one.at[2];
        const length = Math.hypot(x, y, z);
        const short = link * 1.92 - length;
        if (short <= 0 || length < 1e-9) continue;
        set(along, x / length, y / length, z / length);
        const amount = -(short * 0.4) / (one.light + two.light);
        push(one, NO_ARM, along, amount);
        push(two, NO_ARM, along, -amount);
      }
    }
    // Two bands lie one on the other near the sleeve.
    if (bands.length > 1) {
      turned(ahead, sleeve.spin.turn, Z);
      for (let i = 1; i < POINTS; i++) {
        const front = bands[0][i];
        const back = bands[1][i];
        const x = front.at[0] - back.at[0];
        const y = front.at[1] - back.at[1];
        const z = front.at[2] - back.at[2];
        const depth = x * ahead[0] + y * ahead[1] + z * ahead[2];
        const aside = Math.hypot(x - ahead[0] * depth, y - ahead[1] * depth, z - ahead[2] * depth);
        const near = 1 - aside / (shape.width * 1.3);
        // They hang from one place and part no faster than the links allow.
        const short = Math.min(shape.ply * 1.3, i * link * 0.15) - depth;
        if (near <= 0 || short <= 0) continue;
        // Gently: a hard push would throw a slack strap about.
        const amount =
          (Math.min(short, 0.004) * 0.5 * Math.min(1, near * 3)) / (front.light + back.light);
        push(front, NO_ARM, ahead, amount);
        push(back, NO_ARM, ahead, -amount);
      }
    }

    // The sleeve holds the bands' ends, one over the other.
    bands.forEach((band, index) => {
      const side = bands.length > 1 ? 0.5 - index : 0;
      joint(sleeve, set(c, 0, shape.mouth, side * shape.ply), band[POINTS - 2], NO_ARM, 0, 0);
      joint(sleeve, set(c, 0, shape.mouth - link, side * shape.ply), band[POINTS - 1], NO_ARM, 0, 0);
    });
    // The clasp swivels under it, and the cards hang on its hook.
    hang();
    cone(sleeve, clasp, Y, CLASP_REACH, 0);
    cards.forEach((card) => {
      // Beyond its reach about the wire a card takes the clasp along.
      turned(a, clasp.spin.turn, Y);
      turned(b, card.spin.turn, Y);
      turned(along, card.spin.turn, Z);
      cross(bend, a, b);
      const lean = Math.atan2(dot(bend, along), dot(a, b));
      // The further it has swung, the more of it lies beside the hook, and the
      // less it can tilt before the wire would run into it.
      cone(clasp, card, Z, CARD_TILT / (1 + 2 * Math.min(1, Math.abs(lean) / 0.6)), 0);
      turned(along, card.spin.turn, Z);
      const over = Math.abs(lean) - CARD_REACH;
      if (over > 0) align(clasp, card, set(bend, along[0], along[1], along[2]), Math.sign(lean) * over, 0);
    });
    for (let place = 0; place < cards.length - 1; place++) {
      const front = order.indexOf(place);
      const back = order.indexOf(place + 1);
      if (order[front] === place && order[back] === place + 1)
        part(cards[front], cards[back]);
    }

    if (grab) {
      const { body, arm, target } = grab;
      if (body.spin) turned(armA, body.spin.turn, arm);
      else set(armA, 0, 0, 0);
      tie(
        body,
        armA,
        null,
        NO_ARM,
        target[0] - body.at[0] - armA[0],
        target[1] - body.at[1] - armA[1],
        target[2] - body.at[2] - armA[2],
        0,
        0,
        weight * HAND * h * h,
      );
    }

    // Last, so nothing above leaves a hole off the hook.
    hang();

    // What the joints did is how everything moves now.
    const loose = Math.exp(-1.6 * h);
    for (const band of bands)
      for (let i = 1; i < band.length; i++) {
        const { at, before, velocity } = band[i];
        velocity[0] = ((at[0] - before[0]) / h) * loose;
        velocity[1] = ((at[1] - before[1]) / h) * loose;
        velocity[2] = ((at[2] - before[2]) / h) * loose;
      }
    const drag = 0.2 * 14 ** settle;
    const friction = 0.35 * 12 ** settle;
    for (const body of solids) {
      const { at, before, velocity, spin } = body;
      velocity[0] = (at[0] - before[0]) / h;
      velocity[1] = (at[1] - before[1]) / h;
      velocity[2] = (at[2] - before[2]) / h;
      const q = spin.turn;
      const p = spin.before;
      const way = q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3] < 0 ? -2 / h : 2 / h;
      set(
        spin.rate,
        way * (q[0] * p[3] - q[3] * p[0] - q[1] * p[2] + q[2] * p[1]),
        way * (q[1] * p[3] - q[3] * p[1] - q[2] * p[0] + q[0] * p[2]),
        way * (q[2] * p[3] - q[3] * p[2] - q[0] * p[1] + q[1] * p[0]),
      );
      const isCard = body !== sleeve && body !== clasp;
      // Air resists a card's face far more than its edge.
      if (isCard) {
        turned(along, q, Z);
        const flat = dot(velocity, along);
        const slowed = flat - flat / (1 + 0.6 * Math.abs(flat) * h);
        velocity[0] -= along[0] * slowed;
        velocity[1] -= along[1] * slowed;
        velocity[2] -= along[2] * slowed;
      }
      const hold = Math.exp(-(isCard ? drag : drag * 2) * h);
      const still = Math.exp(-(isCard ? friction + (grab?.body === body ? 4 : 0) + (time < settled ? 7 : 0) : body === clasp ? 24 : 9) * h);
      for (let k = 0; k < 3; k++) {
        velocity[k] = clamp(velocity[k] * hold, -60, 60);
        spin.rate[k] = clamp(spin.rate[k] * still, -40, 40);
      }
      // Dry friction on the wire: a card stops, instead of swaying for ever
      // smaller. Moving air keeps it loose.
      const rate = Math.hypot(spin.rate[0], spin.rate[1], spin.rate[2]);
      if (rate > 0 && grab?.body !== body) {
        const kept = Math.max(0, 1 - ((0.12 + 0.3 * settle) * Math.max(0, 1 - 1.7 * breeze) * h) / rate);
        for (let k = 0; k < 3; k++) spin.rate[k] *= kept;
      }
    }
    // Cloth takes up most of a pull instead of throwing it back.
    const [ax, ay, az] = shape.anchor;
    set(along, sleeve.at[0] - ax, sleeve.at[1] - ay - lifted, sleeve.at[2] - az);
    const run = Math.hypot(along[0], along[1], along[2]);
    if (run > shape.drop + shape.mouth * 0.9) {
      set(along, along[0] / run, along[1] / run, along[2] / run);
      const taken = 1 - Math.exp(-(3 + 9 * settle) * h);
      for (const body of solids) {
        const out = dot(body.velocity, along) * taken;
        body.velocity[0] -= along[0] * out;
        body.velocity[1] -= along[1] * out;
        body.velocity[2] -= along[2] * out;
      }
    }
    // Bands do not bend sideways, so they hold the sleeve square to the view.
    turned(upright, sleeve.spin.turn, Y);
    const aside = facing(sleeve, upright, Z);
    torque(sleeve, upright, -90 * aside - 1.2 * dot(sleeve.spin.rate, upright), h);
  };

  /** Cards that have swung apart change places on the hook at once. They are
   * laid flat against one another first, so none cuts through the next. */
  const reorder = (next: number[]) => {
    turned(ahead, clasp.spin.turn, Z);
    set(along, 0, 0, 0);
    for (const card of cards) {
      turned(c, card.spin.turn, Z);
      for (let k = 0; k < 3; k++) along[k] += c[k] / cards.length;
    }
    set(c, 0, shape.card.height / 2 - shape.card.hole, 0);
    cards.forEach((card, index) => {
      const { at, spin } = card;
      turned(a, spin.turn, c);
      for (let k = 0; k < 3; k++) at[k] += a[k] + ahead[k] * (slot(next[index]) - slot(order[index]));
      turned(b, spin.turn, Z);
      cross(bend, b, along);
      twist(spin.turn, bend[0], bend[1], bend[2]);
      turned(a, spin.turn, c);
      for (let k = 0; k < 3; k++) at[k] -= a[k];
    });
    order = next;
    settled = time + SETTLE;
  };

  /** Put the strap's ends where they hang from. */
  const pin = () => {
    const [x, y, z] = shape.anchor;
    bands.forEach((band, index) => {
      const side = bands.length > 1 ? (index ? 1 : -1) : 0;
      set(band[0].at, x + side * shape.spread, y + lifted, z);
      band[0].before.set(band[0].at);
    });
  };

  /** The length of a band at rest, from its end to the sleeve's mouth. */
  const measure = () => {
    const { drop, spread, ply } = shape;
    const reach = bands.length > 1 ? Math.hypot(drop, spread, ply / 2) : drop;
    link = reach / (POINTS - 2);
    return reach;
  };

  const place = (enter: Entrance) => {
    const [x, y, z] = shape.anchor;
    const { drop, spread } = shape;
    const reach = measure();
    turn = 0;
    turns = 0;
    lastTurn = 0;
    calm = 0;
    grab = null;
    swap = null;
    settled = 0;
    // Where the sleeve's mouth starts, and which way everything hangs from it.
    const mouth = vec(x, y - drop, z);
    let angle = 0;
    lift = 0;
    lifted = 0;
    if (enter === "left" || enter === "right") {
      const side = enter === "left" ? -1 : 1;
      set(mouth, x + side * (reach - spread) * 0.98, y - drop * 0.12, z);
      angle = (side * Math.PI) / 2.2;
    } else if (enter === "top") {
      lift = drop + shape.mouth + shape.hook + shape.card.height;
      lifted = lift;
      mouth[1] += lift;
    }
    const down = vec(Math.sin(angle), -Math.cos(angle), 0);
    bands.forEach((band, index) => {
      const side = bands.length > 1 ? (index ? 1 : -1) : 0;
      const deep = bands.length > 1 ? (0.5 - index) * shape.ply : 0;
      for (let i = 0; i < POINTS; i++) {
        const t = Math.min(1, i / (POINTS - 2));
        const { at, before, velocity } = band[i];
        set(
          at,
          x + side * spread + (mouth[0] - x - side * spread) * t,
          y + lift + (mouth[1] - y - lift) * t,
          z + (mouth[2] - z + deep) * t,
        );
        if (i === POINTS - 1)
          set(at, at[0] + down[0] * link, at[1] + down[1] * link, at[2]);
        before.set(at);
        velocity.fill(0);
      }
    });
    const rest = (body: Solid, below: number, lean: number, deep: number) => {
      const { at, before, velocity, spin } = body;
      set(at, mouth[0] + down[0] * below, mouth[1] + down[1] * below, mouth[2] + deep);
      before.set(at);
      velocity.fill(0);
      spin.rate.fill(0);
      spin.turn.set([0, 0, Math.sin(lean / 2), Math.cos(lean / 2)]);
      spin.before.set(spin.turn);
    };
    rest(sleeve, shape.mouth, angle, 0);
    rest(clasp, shape.mouth, angle, 0);
    const toHole = shape.mouth + shape.hook;
    const arm = shape.card.height / 2 - shape.card.hole;
    cards.forEach((card, index) => {
      const back = order[index];
      // Dropped in, the cards arrive fanned out, the front one to the right;
      // otherwise those behind lean as they do at rest.
      const fanned =
        enter === "top"
          ? back < 0.5 ? 0.3 : -0.22 * back
          : shape.fan * Math.ceil(back - 0.5) * (back % 2 > 0.5 ? 1 : -1);
      const lean = angle + fanned;
      rest(card, toHole, lean, slot(back));
      card.at[0] += Math.sin(lean) * arm;
      card.at[1] -= Math.cos(lean) * arm;
      card.before.set(card.at);
      if (enter === "top") card.spin.rate[2] = back < 0.5 ? 2.2 : -1.8 * back;
    });
    since = 0;
    if (lift)
      for (const body of [sleeve, clasp, ...cards, ...bands.flatMap((band) => band.slice(1))])
        body.velocity[1] = (-3 * lift) / DROP_TIME;
  };

  const lanyard = {
    feel,
    get bands() {
      return bands;
    },
    get sleeve() {
      return sleeve;
    },
    get clasp() {
      return clasp;
    },
    get cards() {
      return cards;
    },
    get order() {
      return order;
    },
    get turned() {
      return turn;
    },
    get held() {
      return grab?.body ?? null;
    },
    get calm() {
      return calm;
    },
    get stir() {
      return stir;
    },
    reshape(next: Shape, entrance?: Entrance) {
      const { card } = next;
      // What carries the cards weighs in proportion to their pull, or a full
      // hook would shake it.
      const pull = next.cards * Math.max(1, lanyard.feel.gravity);
      const fresh =
        entrance !== undefined ||
        pull !== load ||
        next.bands !== bands.length ||
        next.cards !== cards.length ||
        JSON.stringify(card) !== JSON.stringify(shape.card) ||
        next.mouth !== shape.mouth ||
        next.hook !== shape.hook;
      shape = next;
      if (!fresh) {
        // The view changed size: the ends move, everything else follows.
        measure();
      } else {
        load = pull;
        bands = Array.from({ length: shape.bands }, () =>
          Array.from({ length: POINTS }, (_, i) => point(i ? POINT_MASS * load : 0)),
        );
        sleeve = solid(SLEEVE_MASS * load, 0.3, 0.6, 0.12);
        // As long and as deep as it is, or its cards could turn it at a touch.
        clasp = solid(
          CLASP_MASS * load,
          0.4,
          Math.max(0.5, 2 * shape.hook),
          Math.max(0.3, shape.cards * shape.pitch),
        );
        cards = Array.from({ length: shape.cards }, () =>
          solid(1, card.width, card.height, card.thickness),
        );
        if (order.length !== shape.cards) order = Array.from(cards.keys());
        place(entrance ?? "none");
      }
      pin();
      calm = 0;
    },
    step(seconds: number) {
      // Always the same step, however uneven the frames, or what hangs still
      // would be nudged by each; what is left over waits for the next frame.
      owed += Math.min(seconds, LONGEST_FRAME);
      const count = Math.floor(owed / STEP + 1e-6);
      if (!count) return;
      const h = STEP;
      const span = count * h;
      owed = Math.max(0, owed - span);
      const from = grab?.from;
      const target = grab?.target;
      const goal = target ? Float64Array.from(target) : null;
      for (let i = 1; i <= count; i++) {
        time += h;
        // The hand moves through the frame, not in one jump at its start.
        if (from && target && goal)
          for (let k = 0; k < 3; k++) target[k] = from[k] + ((goal[k] - from[k]) * i) / count;
        if (swap && time >= swap.at) {
          reorder(swap.order);
          swap = null;
        }
        if (lifted > 0) {
          since += h;
          lifted = lift * (1 - Math.min(1, since / DROP_TIME)) ** 3;
          pin();
        }
        stepOnce(h);
      }
      if (from && goal) from.set(goal);
      // What anyone can see of it: how far everything came in this frame.
      let energy = 0;
      [sleeve, clasp, ...cards].forEach(({ at, spin }, index) => {
        const was = (seen[index] ??= new Float64Array(7));
        for (let k = 0; k < 3; k++) energy += ((at[k] - was[k]) / span) ** 2;
        const same = was[3] * spin.turn[0] + was[4] * spin.turn[1] + was[5] * spin.turn[2] + was[6] * spin.turn[3];
        energy += 1.2 * Math.max(0, 1 - same * same) / (span * span);
        was.set(at);
        was.set(spin.turn, 3);
      });
      if (!Number.isFinite(energy)) place("none");
      stir = energy;
      calm = energy < 6e-4 && !grab ? calm + span : 0;
    },
    flip(way: 1 | -1) {
      turns = Math.abs(turns) < 1 ? Math.PI * way : 0;
      const spinWay = Math.sign(turns - turn) || way;
      turned(upright, clasp.spin.turn, Y);
      for (const card of cards)
        for (let k = 0; k < 3; k++) card.spin.rate[k] += upright[k] * 7 * spinWay;
      calm = 0;
    },
    raise(card: number) {
      const from = order[card];
      if (!from || swap) return;
      swap = {
        order: order.map((at, index) => (index === card ? 0 : at < from ? at + 1 : at)),
        at: time + SWAP_AFTER,
      };
      // The one that comes forward swings out to one side and those before it
      // to the other; they change places once they are apart.
      cards.forEach((body, index) => {
        if (order[index] > from) return;
        turned(a, body.spin.turn, Z);
        const kick = index === card ? -14 : 9;
        for (let k = 0; k < 3; k++) body.spin.rate[k] += a[k] * kick;
      });
      calm = 0;
    },
    grab(body: Body, x: number, y: number, z: number) {
      const arm = set(vec(), x - body.at[0], y - body.at[1], z - body.at[2]);
      if (body.spin) turned(arm, body.spin.turn, Float64Array.from(arm), -1);
      grab = { body, arm, from: vec(x, y, z), target: vec(x, y, z) };
      calm = 0;
    },
    drag(x: number, y: number, z: number) {
      if (grab) set(grab.target, x, y, z);
    },
    release() {
      grab = null;
      // However hard the throw, the cards stay in reach.
      for (const body of [sleeve, clasp, ...cards, ...bands.flat()]) {
        const speed = Math.hypot(...body.velocity);
        if (speed > THROW) for (let k = 0; k < 3; k++) body.velocity[k] *= THROW / speed;
      }
    },
    fan(x: number, y: number, z: number, vx: number, vy: number) {
      for (const card of cards) {
        if (grab?.body === card) continue;
        turned(a, card.spin.turn, set(b, x - card.at[0], y - card.at[1], z - card.at[2]), -1);
        const outX = Math.max(0, Math.abs(a[0]) - shape.card.width / 2);
        const outY = Math.max(0, Math.abs(a[1]) - shape.card.height / 2);
        const near = Math.exp(-(outX * outX + outY * outY) / 0.12);
        if (near < 0.02) continue;
        const force = near * 0.02;
        card.velocity[0] += clamp(vx * force, -0.4, 0.4);
        card.velocity[1] += clamp(vy * force, -0.4, 0.4);
        card.spin.rate[1] += clamp(vx * force * a[0] * 0.8, -0.5, 0.5);
        card.spin.rate[2] += clamp((b[0] * vy - b[1] * vx) * force * 0.7, -0.5, 0.5);
      }
      calm = 0;
    },
  };
  lanyard.reshape(first, enter);
  return lanyard;
}
