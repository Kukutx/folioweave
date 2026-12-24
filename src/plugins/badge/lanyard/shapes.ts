import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/*
 * Solids with exact, smooth normals, so small rounded parts catch the light
 * as real ones do: a profile swept round an outline, a lathed profile, a
 * bent wire, and flat caps with holes.
 */

/** A closed outline, anticlockwise, with its outward normals. */
export type Outline = { x: number; y: number; nx: number; ny: number }[];
/** A point of a swept profile: how far out of the outline and how high, and
 * the same for its normal. */
export type ProfilePoint = readonly [out: number, up: number, nOut: number, nUp: number];

export const roundedRect = (width: number, height: number, radius: number, steps = 10): Outline => {
  const r = Math.min(radius, width / 2, height / 2);
  const outline: Outline = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (width / 2 - r);
    const cy = (corner < 2 ? 1 : -1) * (height / 2 - r);
    for (let i = 0; i <= steps; i++) {
      const angle = ((corner + i / steps) * Math.PI) / 2;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      outline.push({ x: cx + nx * r, y: cy + ny * r, nx, ny });
    }
  }
  return outline;
};

export const circle = (radius: number, steps = 32, y = 0): Outline =>
  Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    return { x: nx * radius, y: y + ny * radius, nx, ny };
  });

/** An outline through points, with corners eased by `ease`. */
export const throughPoints = (points: readonly (readonly [number, number])[], ease = 0.5): Outline => {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    "catmullrom",
    ease,
  );
  const spots = curve.getSpacedPoints(96).slice(0, -1);
  return spots.map(({ x, y }, i) => {
    const before = spots[(i + spots.length - 1) % spots.length];
    const after = spots[(i + 1) % spots.length];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const size = Math.hypot(dx, dy) || 1;
    return { x, y, nx: dy / size, ny: -dx / size };
  });
};

const build = (positions: number[], normals: number[], uvs: number[], index: number[]) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
};

/** Sweep `profile` round `outline`, which lies in the xy plane; up is z.
 * `inward` makes the wall of a hole. */
export const sweep = (outline: Outline, profile: readonly ProfilePoint[], inward = false) => {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const count = outline.length + 1;
  const way = inward ? -1 : 1;
  profile.forEach(([out, up, nOut, nUp], row) => {
    const size = Math.hypot(nOut, nUp) || 1;
    for (let i = 0; i < count; i++) {
      const { x, y, nx, ny } = outline[i % outline.length];
      positions.push(x + nx * out * way, y + ny * out * way, up);
      normals.push((nx * nOut * way) / size, (ny * nOut * way) / size, nUp / size);
      uvs.push(i / outline.length, row / (profile.length - 1));
    }
  });
  for (let row = 0; row < profile.length - 1; row++)
    for (let i = 0; i < count - 1; i++) {
      const a = row * count + i;
      const b = a + count;
      if (inward) index.push(a, b, a + 1, b, b + 1, a + 1);
      else index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return build(positions, normals, uvs, index);
};

/** A flat cap: `outline` (moved in by `inset`) with `holes`, at height `z`,
 * facing up or down z. `bow` leans its normals outwards, as a card that is
 * never quite flat, so a highlight travels over it. */
export const cap = (
  outline: Outline,
  holes: readonly Outline[],
  z: number,
  up: boolean,
  { inset = 0, bow = 0, size = [1, 1] as readonly [number, number] } = {},
) => {
  const at = ({ x, y, nx, ny }: Outline[number], move: number) =>
    new THREE.Vector2(x + nx * move, y + ny * move);
  const shape = outline.map((point) => at(point, -inset));
  const cuts = holes.map((hole) => hole.map((point) => at(point, inset)).reverse());
  const triangles = THREE.ShapeUtils.triangulateShape(shape, cuts);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const side = up ? 1 : -1;
  for (const { x, y } of [...shape, ...cuts.flat()]) {
    positions.push(x, y, z);
    const nx = (x / size[0]) * 2 * bow;
    const ny = (y / size[1]) * 2 * bow;
    const length = Math.hypot(nx, ny, 1);
    normals.push(nx / length, ny / length, side / length);
    uvs.push(side * (x / size[0]) + 0.5, y / size[1] + 0.5);
  }
  return build(positions, normals, uvs, triangles.flatMap(([a, b, c]) => (up ? [a, b, c] : [a, c, b])));
};

/** The rounded edge of a plate from `-half` to `half`, `r` its rounding. */
export const edgeProfile = (half: number, r: number, steps = 5): ProfilePoint[] => {
  const points: ProfilePoint[] = [];
  for (const end of [-1, 1])
    for (let i = 0; i <= steps; i++) {
      const angle = ((end < 0 ? i - steps : i) / steps) * (Math.PI / 2);
      points.push([
        r * (Math.cos(angle) - 1),
        end * (half - r) + r * Math.sin(angle),
        Math.cos(angle),
        Math.sin(angle),
      ]);
    }
  return points;
};

/** A plate: rounded edges, caps and holes. */
export const plate = (outline: Outline, holes: readonly Outline[], thickness: number, r: number) => {
  const profile = edgeProfile(thickness / 2, r, 3);
  return [
    sweep(outline, profile),
    ...holes.map((hole) => sweep(hole, profile, true)),
    cap(outline, holes, thickness / 2, true, { inset: r }),
    cap(outline, holes, -thickness / 2, false, { inset: r }),
  ];
};

/** Turn a profile of radius and height about y, edges kept crisp. */
export const lathe = (points: readonly (readonly [radius: number, y: number])[], steps = 36) =>
  new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    steps,
  );

/** A disc with a rounded rim, its axis along y. */
export const puck = (radius: number, height: number, y: number, r = height * 0.42) => {
  const points: [number, number][] = [[0.0001, y - height / 2]];
  for (const end of [-1, 1])
    for (let i = 0; i <= 5; i++) {
      const angle = ((end < 0 ? i - 5 : i) / 5) * (Math.PI / 2);
      points.push([
        radius - r + r * Math.cos(angle),
        y + end * (height / 2 - r) + r * Math.sin(angle),
      ]);
    }
  points.push([0.0001, y + height / 2]);
  return lathe(points);
};

/** A bent wire through points; open ends are rounded off. */
export const wire = (
  points: readonly (readonly [number, number, number])[],
  radius: number,
  { closed = false, segments = 80, around = 14, tension = 0.5 } = {},
) => {
  const curve = new THREE.CatmullRomCurve3(
    points.map((point) => new THREE.Vector3(...point)),
    closed,
    "catmullrom",
    tension,
  );
  const parts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(curve, segments, radius, around, closed)];
  if (!closed)
    for (const end of [0, 1]) {
      const ball = new THREE.SphereGeometry(radius, around, 10);
      const { x, y, z } = curve.getPoint(end);
      parts.push(ball.translate(x, y, z));
    }
  return parts;
};

/** One geometry of several parts, which are given up; null for none. */
export const merged = (parts: THREE.BufferGeometry[]) => {
  if (!parts.length) return null;
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const geometry = mergeGeometries(flat);
  for (const part of [...parts, ...flat]) part.dispose();
  return geometry;
};
