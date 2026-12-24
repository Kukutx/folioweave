import * as THREE from "three";
import type { StrapMaterial } from "./looks.ts";
import { POINTS, type Body } from "./physics.ts";

/*
 * The strap: a solid ribbon or cord laid along the simulated points, with
 * real thickness, that keeps its width through any swing; and what it is
 * made of, drawn as tiling height maps.
 */

/** Rows along one band. */
export const ROWS = 60;

type Section = {
  /** Across and through the strap, their normals, and the printed place. */
  points: { u: number; v: number; nu: number; nv: number; s: number }[];
};

const flatSection = (width: number, ply: number): Section => {
  const r = ply / 2;
  const half = width / 2 - r;
  const points: Section["points"] = [];
  for (const side of [1, -1]) {
    // One face, a little domed as woven tape is, then the edge beside it.
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const across = (t * 2 - 1) * half * side;
      const lean = (t * 2 - 1) * side * 0.16;
      const size = Math.hypot(lean, 1);
      points.push({
        u: across,
        v: side * r * (1 - 0.18 * (t * 2 - 1) ** 2),
        nu: lean / size,
        nv: side / size,
        s: 0.03 + t * 0.94,
      });
    }
    for (let i = 1; i <= 3; i++) {
      const angle = Math.PI / 2 - (i / 4) * Math.PI;
      const nu = Math.cos(angle) * side;
      const nv = Math.sin(angle) * side;
      points.push({ u: half * side + nu * r, v: nv * r * 0.86, nu, nv, s: 0.97 + i * 0.0075 });
    }
  }
  points.push({ ...points[0], s: 1 });
  return { points };
};

const roundSection = (width: number): Section => ({
  points: Array.from({ length: 13 }, (_, i) => {
    const angle = Math.PI - (i / 12) * Math.PI * 2;
    const nu = Math.cos(angle);
    const nv = Math.sin(angle);
    return { u: (nu * width) / 2, v: (nv * width) / 2, nu, nv, s: i / 12 };
  }),
});

export type Ribbon = {
  geometry: THREE.BufferGeometry;
  /** Lay it along `rows` points facing `faces` (flat xyz lists). */
  lay: (path: Float32Array, faces: Float32Array, rows: number) => void;
};

/** A strap of one width; `length` of print starts at its far end. */
export const createRibbon = (rows: number, width: number, ply: number, round: boolean): Ribbon => {
  const { points: section } = round ? roundSection(width) : flatSection(width, ply);
  const around = section.length;
  const position = new Float32Array(rows * around * 3);
  const normal = new Float32Array(rows * around * 3);
  const uv = new Float32Array(rows * around * 2);
  const index: number[] = [];
  for (let row = 0; row < rows - 1; row++)
    for (let i = 0; i < around - 1; i++) {
      // The two faces are printed each from its own left: no joining strip.
      const a = row * around + i;
      const b = a + around;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geometry = new THREE.BufferGeometry();
  const dynamic = (array: Float32Array, size: number) =>
    new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", dynamic(position, 3));
  geometry.setAttribute("normal", dynamic(normal, 3));
  geometry.setAttribute("uv", dynamic(uv, 2));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);

  const lay: Ribbon["lay"] = (path, faces, count) => {
    let along = 0;
    // The last good direction across, for where the strap runs at the eye.
    let ax = 1;
    let ay = 0;
    let az = 0;
    for (let k = count - 1; k >= 0; k--) {
      const at = k * 3;
      const before = Math.max(0, k - 1) * 3;
      const after = Math.min(count - 1, k + 1) * 3;
      let tx = path[after] - path[before];
      let ty = path[after + 1] - path[before + 1];
      let tz = path[after + 2] - path[before + 2];
      const run = Math.hypot(tx, ty, tz) || 1;
      tx /= run;
      ty /= run;
      tz /= run;
      const fx = faces[at];
      const fy = faces[at + 1];
      const fz = faces[at + 2];
      let cx = fy * tz - fz * ty;
      let cy = fz * tx - fx * tz;
      let cz = fx * ty - fy * tx;
      // Weigh in the direction before it where the strap points at its face.
      const firm = Math.hypot(cx, cy, cz);
      const hold = firm < 0.35 ? 0.35 - firm : 0;
      cx += ax * hold;
      cy += ay * hold;
      cz += az * hold;
      const off = cx * tx + cy * ty + cz * tz;
      cx -= tx * off;
      cy -= ty * off;
      cz -= tz * off;
      const size = Math.hypot(cx, cy, cz) || 1;
      ax = cx / size;
      ay = cy / size;
      az = cz / size;
      const nx = ty * az - tz * ay;
      const ny = tz * ax - tx * az;
      const nz = tx * ay - ty * ax;
      if (k < count - 1)
        along += Math.hypot(path[after] - path[at], path[after + 1] - path[at + 1], path[after + 2] - path[at + 2]);
      for (let i = 0; i < around; i++) {
        const { u, v, nu, nv, s } = section[i];
        const to = (k * around + i) * 3;
        position[to] = path[at] + ax * u + nx * v;
        position[to + 1] = path[at + 1] + ay * u + ny * v;
        position[to + 2] = path[at + 2] + az * u + nz * v;
        normal[to] = ax * nu + nx * nv;
        normal[to + 1] = ay * nu + ny * nv;
        normal[to + 2] = az * nu + nz * nv;
        const print = (k * around + i) * 2;
        uv[print] = s;
        uv[print + 1] = along / width;
      }
    }
    for (const name of ["position", "normal", "uv"]) geometry.attributes[name].needsUpdate = true;
  };
  return { geometry, lay };
};

/** Smooth rows through a band's simulated points, turning its face from the
 * viewer (at its end above) to the sleeve's front. */
export const tracePath = (
  band: readonly Body[],
  front: THREE.Vector3,
  path: Float32Array,
  faces: Float32Array,
  rows: number,
) => {
  const last = POINTS - 1;
  for (let row = 0; row < rows; row++) {
    const s = (row / (rows - 1)) * last;
    const i = Math.min(last - 1, Math.floor(s));
    const t = s - i;
    const a = band[Math.max(0, i - 1)].at;
    const b = band[i].at;
    const c = band[i + 1].at;
    const d = band[Math.min(last, i + 2)].at;
    const t2 = t * t;
    const t3 = t2 * t;
    const wa = -0.5 * t3 + t2 - 0.5 * t;
    const wb = 1.5 * t3 - 2.5 * t2 + 1;
    const wc = -1.5 * t3 + 2 * t2 + 0.5 * t;
    const wd = 0.5 * t3 - 0.5 * t2;
    for (let k = 0; k < 3; k++) path[row * 3 + k] = a[k] * wa + b[k] * wb + c[k] * wc + d[k] * wd;
    const near = Math.min(1, row / (rows - 1) / 0.9);
    const turn = near * near * (3 - 2 * near);
    faces[row * 3] = front.x * turn;
    faces[row * 3 + 1] = front.y * turn;
    faces[row * 3 + 2] = front.z * turn + 1 - turn;
  }
};

/** The strap below a sleeve, folded round a bar. */
export const traceLoop = (from: number, bar: number, around: number, ply: number) => {
  const spots: [number, number][] = [
    [ply * 0.54, from],
    [ply * 0.6, from - 0.03],
  ];
  const r = around + ply / 2;
  for (let i = 0; i <= 12; i++) {
    const angle = 0.1 + (i / 12) * (Math.PI - 0.2);
    spots.push([r * Math.cos(angle), bar - r * Math.sin(angle)]);
  }
  spots.push([-ply * 0.6, from - 0.03], [-ply * 0.54, from]);
  const path = new Float32Array(spots.length * 3);
  const faces = new Float32Array(spots.length * 3);
  spots.forEach(([z, y], i) => {
    path.set([0, y, z], i * 3);
    const angle = i < 2 ? 0 : i > spots.length - 3 ? Math.PI : 0.1 + ((i - 2) / 12) * (Math.PI - 0.2);
    faces.set([0, -Math.sin(angle), Math.cos(angle)], i * 3);
  });
  return { path, faces, rows: spots.length };
};

type Textile = {
  round: boolean;
  /** Thickness against width. */
  ply: number;
  /** Width against a flat strap's. */
  width: number;
  /** Depth of the texture's relief, and of the shade between threads. */
  relief: number;
  shade: number;
  height: (u: number, v: number) => number;
  look: THREE.MeshPhysicalMaterialParameters;
  stitched?: boolean;
};

const fract = (value: number) => value - Math.floor(value);
/** The round top of a thread, 0 at its sides. */
const thread = (phase: number) => Math.sqrt(Math.max(0, 1 - (fract(phase) * 2 - 1) ** 2));
const wave = (value: number) => 0.5 + 0.5 * Math.sin(value * Math.PI * 2);
/** Pebbles for leather: distance to the nearest of a jittered, tiling grid. */
const pebbles = (u: number, v: number, cells: number) => {
  const x = u * cells;
  const y = v * cells;
  let first = 9;
  let second = 9;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(x) + i;
      const cy = Math.floor(y) + j;
      const seed = ((cx + cells) % cells) * 127.1 + ((cy + cells) % cells) * 311.7;
      const px = cx + fract(Math.sin(seed) * 43758.5453);
      const py = cy + fract(Math.sin(seed + 74.7) * 43758.5453);
      const d = Math.hypot(px - x, py - y);
      if (d < first) {
        second = first;
        first = d;
      } else if (d < second) second = d;
    }
  return Math.min(1, (second - first) * 1.7);
};

export const TEXTILES: Record<StrapMaterial, Textile> = {
  woven: {
    round: false,
    ply: 0.095,
    width: 1,
    relief: 1.5,
    shade: 0.34,
    // Twill: ribs that climb across the strap, with a corded edge.
    height: (u, v) => {
      const edge = Math.min(u, 1 - u);
      if (edge < 0.05) return thread(edge / 0.05) * (0.7 + 0.3 * wave(v * 22));
      return thread(u * 22 + v * 14) * (0.68 + 0.32 * thread(v * 28 - u * 11));
    },
    look: { roughness: 0.88, sheen: 0.4, sheenRoughness: 0.55 },
  },
  satin: {
    round: false,
    ply: 0.07,
    width: 1,
    relief: 0.45,
    shade: 0.1,
    height: (u, v) => {
      const edge = Math.min(u, 1 - u);
      return edge < 0.035 ? thread(edge / 0.035) : 0.6 + 0.4 * wave(v * 40);
    },
    look: { roughness: 0.36, sheen: 1, sheenRoughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.42 },
  },
  leather: {
    round: false,
    ply: 0.15,
    width: 0.86,
    relief: 1.3,
    shade: 0.2,
    height: (u, v) => pebbles(u, v, 15),
    look: { roughness: 0.52, clearcoat: 0.22, clearcoatRoughness: 0.5 },
    stitched: true,
  },
  soft: {
    round: false,
    ply: 0.2,
    width: 1,
    relief: 0,
    shade: 0,
    height: () => 1,
    look: { roughness: 0.62, sheen: 0.25, sheenRoughness: 0.6 },
  },
  cord: {
    round: true,
    ply: 1,
    width: 0.34,
    relief: 1.6,
    shade: 0.42,
    // A braid: strands cross over and under each other round the cord.
    height: (u, v) => {
      const a = u * 6 + v * 1.0;
      const b = u * 6 - v * 1.0;
      const over = (Math.floor(a) + Math.floor(b)) % 2 === 0;
      return over ? thread(a) * (0.7 + 0.3 * thread(b)) : thread(b) * (0.7 + 0.3 * thread(a)) * 0.92;
    },
    look: { roughness: 0.86, sheen: 0.4, sheenRoughness: 0.6 },
  },
  chain: {
    round: true,
    ply: 1,
    width: 0.24,
    relief: 0,
    shade: 0,
    height: () => 1,
    look: { roughness: 0.2, metalness: 1 },
  },
};

const TILE = 256;

/** A textile's relief as a normal map, and the shade between its threads. */
export const weave = (kind: StrapMaterial) => {
  const { height, relief, shade } = TEXTILES[kind];
  if (!relief) return null;
  const heights = new Float32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++)
      heights[y * TILE + x] = height((x + 0.5) / TILE, (y + 0.5) / TILE);
  const normals = new Uint8Array(TILE * TILE * 4);
  const shades = new ImageData(TILE, TILE);
  const wrap = (value: number) => (value + TILE) % TILE;
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const i = (y * TILE + x) * 4;
      const dx = heights[y * TILE + wrap(x + 1)] - heights[y * TILE + wrap(x - 1)];
      const dy = heights[wrap(y + 1) * TILE + x] - heights[wrap(y - 1) * TILE + x];
      const size = Math.hypot(dx * relief, dy * relief, 1);
      normals[i] = 127.5 - (dx * relief * 127.5) / size;
      normals[i + 1] = 127.5 - (dy * relief * 127.5) / size;
      normals[i + 2] = 127.5 + 127.5 / size;
      normals[i + 3] = 255;
      const tone = 255 * (1 - shade * (1 - heights[y * TILE + x]));
      shades.data.set([tone, tone, tone, 255], i);
    }
  const normalMap = new THREE.DataTexture(normals, TILE, TILE);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.needsUpdate = true;
  const shadeCanvas = document.createElement("canvas");
  shadeCanvas.width = TILE;
  shadeCanvas.height = TILE;
  shadeCanvas.getContext("2d")?.putImageData(shades, 0, 0);
  return { normalMap, shadeCanvas };
};

export type Print = {
  color: string;
  ink: string;
  image: HTMLImageElement | null;
  text?: string;
  font: string;
};

/** Paint one repeat of the strap; returns its length against its width. */
export const paintStrap = (
  canvas: HTMLCanvasElement,
  kind: StrapMaterial,
  shade: HTMLCanvasElement | undefined,
  { color, ink, image, text, font }: Print,
) => {
  const across = TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return 1;
  const type = `600 ${across * 0.42}px ${font}`;
  ctx.font = type;
  const words = text?.trim();
  let tiles = 2;
  if (image) tiles = Math.max(0.25, image.width / image.height);
  else if (words) tiles = ctx.measureText(words).width / across + 1.4;
  // Whole tiles, so the weave meets itself; at most what a texture holds.
  tiles = Math.min(12, Math.max(1, Math.round(tiles)));
  canvas.width = across;
  canvas.height = across * tiles;
  const length = canvas.height;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, across, length);
  if (image || words) {
    ctx.save();
    ctx.translate(across, 0);
    ctx.rotate(Math.PI / 2);
    if (image) ctx.drawImage(image, 0, 0, length, across);
    else if (words) {
      ctx.font = type;
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(words, length / 2, across * 0.52);
    }
    ctx.restore();
  }
  if (TEXTILES[kind].stitched) {
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.62;
    ctx.lineCap = "round";
    ctx.lineWidth = across * 0.022;
    ctx.setLineDash([across * 0.085, across * 0.0817]);
    for (const x of [0.1, 0.9]) {
      ctx.beginPath();
      ctx.moveTo(across * x, 0);
      ctx.lineTo(across * x, length);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }
  if (shade) {
    ctx.globalCompositeOperation = "multiply";
    for (let y = 0; y < length; y += across) ctx.drawImage(shade, 0, y);
    ctx.globalCompositeOperation = "source-over";
  }
  return tiles;
};
