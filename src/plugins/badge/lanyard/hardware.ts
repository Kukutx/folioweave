import * as THREE from "three";
import type { LookSettings } from "./looks.ts";
import {
  cap,
  circle,
  plate,
  puck,
  roundedRect,
  sweep,
  throughPoints,
  wire,
  type ProfilePoint,
} from "./shapes.ts";

/*
 * What joins the strap to the cards, by name. Each kind says where the strap
 * enters it, where its hook holds the cards and the hole that takes, and
 * builds its parts in two halves that turn on each other: the one the strap
 * holds and the one the cards hang from. Both have their origin at the
 * swivel between them, y up.
 */

export type HardwareInput = {
  /** Width and thickness of the strap, and how many bands enter. */
  width: number;
  ply: number;
  bands: number;
  /** From the middle of the hook to the outermost face of the cards. */
  stack: number;
};

export type Hole = { width: number; height: number; drop: number };

export type Hardware = {
  /** The strap's way in above the swivel, and the hook below it. */
  mouth: number;
  hook: number;
  /** Radius of the wire through the hole. */
  wire: number;
  hole: Hole;
  /** `band` parts are satin, `clasp` parts are the darker cast. */
  upper: { band: THREE.BufferGeometry[]; clasp: THREE.BufferGeometry[] };
  lower: { clasp: THREE.BufferGeometry[] };
  /** The strap below its sleeve, folded round a bar: down, round and up. */
  loop: { from: number; bar: number; around: number } | null;
};

/** A tube of sheet metal round the strap, from `low` to `high`. */
const sleeve = (width: number, depth: number, low: number, high: number) => {
  const wall = 0.013;
  const lip = wall / 2;
  const profile: ProfilePoint[] = [];
  for (const [centre, start] of [
    [low + lip, Math.PI],
    [high - lip, 0],
  ])
    for (let i = 0; i <= 6; i++) {
      const angle = start + (i / 6) * Math.PI;
      const out = Math.cos(angle);
      const up = Math.sin(angle);
      profile.push([-lip + lip * out, centre + lip * up, out, up]);
    }
  profile.push([-wall, low + lip, -1, 0]);
  // Its faces are a little rounded, so light rolls over them.
  const outline = roundedRect(width, depth, depth * 0.46, 8).map((point) => {
    const nx = point.nx + (point.x / width) * 0.62 * Math.abs(point.ny);
    const size = Math.hypot(nx, point.ny);
    return { ...point, nx: nx / size, ny: point.ny / size };
  });
  return sweep(outline, profile).rotateX(-Math.PI / 2);
};

const clasp = ({ width, ply, bands, stack }: HardwareInput): Hardware => {
  const tube = 0.0195;
  const bar = 0.135;
  const low = 0.272;
  const mouth = low + 0.318;
  const hook = 0.445;
  const thick = 0.0205;
  const front = stack + thick + 0.006;
  const half = Math.max(0.155, width / 2 + 0.036);
  const round = bar / 2;
  const depth = Math.max(bands, 2) * ply + 0.036;

  // An oval of wire: two bars joined by half circles.
  const ring: [number, number, number][] = [];
  for (const side of [1, -1]) {
    for (const x of [-0.6, 0, 0.6]) ring.push([side * x * (half - round), side > 0 ? 0 : bar, 0]);
    for (let i = 0; i <= 6; i++) {
      const angle = (i / 6 - 0.5) * Math.PI;
      ring.push([
        side * (half - round + round * Math.cos(angle)),
        round + side * round * Math.sin(angle),
        0,
      ]);
    }
  }

  const claw = throughPoints([
    [0.047, -0.062],
    [0, -0.058],
    [-0.047, -0.062],
    [-0.058, -0.125],
    [-0.081, -0.215],
    [-0.069, -0.233],
    [-0.045, -0.205],
    [0, -0.186],
    [0.045, -0.205],
    [0.069, -0.233],
    [0.081, -0.215],
    [0.058, -0.125],
  ]);
  const lever = plate(roundedRect(0.135, 0.036, 0.018), [], 0.026, 0.01).map((part) =>
    part.rotateZ(-0.42).translate(0.108, -0.186, -0.004),
  );
  return {
    mouth,
    hook,
    wire: thick,
    hole: { width: 0.076, height: 0.076, drop: 0.102 },
    upper: {
      band: [sleeve(width + 0.034, depth, low, mouth)],
      clasp: [
        ...wire(ring, tube, { closed: true, segments: 96, tension: 0.4 }),
        puck(0.042, 0.036, 0.036),
        puck(0.056, 0.046, 0.001),
        puck(0.031, 0.04, -0.028),
      ],
    },
    lower: {
      clasp: [
        puck(0.054, 0.027, -0.046),
        ...plate(claw, [circle(0.0145, 20, -0.128)], 0.042, 0.012),
        ...lever,
        // The hook: down in front of the cards, then through their holes.
        ...wire(
          [
            [0.044, -0.072, 0.008],
            [0.054, -0.13, Math.min(front, 0.045 + front * 0.3)],
            [0.075, -0.22, front],
            [0.104, -0.32, front],
            [0.098, -0.41, front],
            [0.05, -0.462, front],
            [0.008, -hook - 0.004, front * 0.72],
            [0, -hook, 0],
            [-0.004, -hook, -front * 0.8],
          ],
          thick,
          { segments: 110 },
        ),
        // Its gate, springing back up behind them.
        ...wire(
          [
            [-0.004, -hook + 0.002, -front * 0.8],
            [-0.05, -0.41, -front],
            [-0.094, -0.33, -front],
            [-0.084, -0.25, -front * 0.7],
            [-0.066, -0.19, -0.008],
          ],
          0.0135,
          { segments: 48 },
        ),
      ],
    },
    loop: { from: low + 0.03, bar, around: tube },
  };
};

const ring = ({ width, ply, bands, stack }: HardwareInput): Hardware => {
  const tube = 0.0125;
  const radius = Math.max(0.1, stack + 0.06);
  const eye = 0.036;
  const low = 0.046;
  const mouth = low + 0.15;
  const depth = bands * ply + 0.032;
  const circleOf = (r: number, thick: number, y: number, turn: number) =>
    new THREE.TorusGeometry(r, thick, 16, 64).rotateY(turn).translate(0, y, 0);
  // A clamp pressed onto the strap: a closed sleeve with a dimple.
  const clamp = roundedRect(width + 0.03, depth, depth * 0.4, 8);
  const lip = 0.012;
  const profile: ProfilePoint[] = [];
  for (const [centre, start] of [
    [low + lip, -Math.PI / 2],
    [mouth - lip, 0],
  ])
    for (let i = 0; i <= 5; i++) {
      const angle = start + ((i / 5) * Math.PI) / 2;
      profile.push([lip * (Math.cos(angle) - 1), centre + lip * Math.sin(angle), Math.cos(angle), Math.sin(angle)]);
    }
  const lid = (y: number, up: boolean) =>
    cap(clamp, [], y, up, { inset: lip }).rotateX(-Math.PI / 2);
  return {
    mouth,
    hook: radius * 2,
    wire: tube,
    hole: { width: 0.3, height: 0.066, drop: 0.12 },
    upper: {
      band: [
        sweep(clamp, profile).rotateX(-Math.PI / 2),
        lid(low, false),
        lid(mouth, true),
        circleOf(eye, 0.0115, eye - 0.024, 0.2),
      ],
      clasp: [],
    },
    lower: { clasp: [circleOf(radius, tube, -radius, 1.12)] },
    loop: null,
  };
};

export const HARDWARE: Record<LookSettings["hardware"], (input: HardwareInput) => Hardware> = {
  clasp,
  ring,
};
