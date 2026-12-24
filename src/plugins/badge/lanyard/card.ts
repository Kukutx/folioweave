import * as THREE from "three";
import { layStock, paintCardBack, paintCardFace, siteFont } from "./face.ts";
import type { Hole } from "./hardware.ts";
import type { LanyardCard, LanyardSettings } from "./looks.ts";
import { cap, circle, edgeProfile, roundedRect, sweep } from "./shapes.ts";
import { FINISHES, createSurface, type Shared, type Surface } from "./surface.ts";

/* One card: a plate with a hole, printed on both sides. */

const SIZES = {
  portrait: [1.6, 2.125],
  landscape: [2.125, 1.6],
} as const;
/** Thickness of a plastic card. */
const THICKNESS = 0.03;
/** Pixels across a printed face. */
const PRINT = 1024;
/** How far a face bows, so light travels over it as the card turns. */
const BOW = 0.055;

export type CardLayout = {
  width: number;
  height: number;
  radius: number;
  thickness: number;
  hole: Hole;
  key: string;
};

export const cardLayout = (s: LanyardSettings, hole: Hole): CardLayout => {
  const [width, height] = SIZES[s.orientation] ?? SIZES.portrait;
  const round = Math.min(1, Math.max(0, s.cornerRadius));
  const radius = 0.03 + (Math.min(width, height) * 0.2 - 0.03) * round;
  const thickness = THICKNESS * Math.min(4, Math.max(0.3, s.cardThickness));
  return {
    width,
    height,
    radius,
    thickness,
    hole,
    key: [width, radius, thickness, hole.width, hole.height, hole.drop].join(),
  };
};

export const buildCard = ({ width, height, radius, thickness, hole }: CardLayout) => {
  const outline = roundedRect(width, height, radius, 14);
  const y = height / 2 - hole.drop;
  const opening =
    hole.width === hole.height
      ? circle(hole.width / 2, 40, y)
      : roundedRect(hole.width, hole.height, hole.height / 2, 10).map((point) => ({
          ...point,
          y: point.y + y,
        }));
  const inset = Math.min(thickness * 0.42, 0.036);
  const profile = edgeProfile(thickness / 2, inset, 5);
  const lip = Math.min(inset, 0.008);
  // The hole's edge is eased less than the card's.
  const mouth = opening.map(({ x, y, nx, ny }) => ({
    x: x + nx * (lip - inset),
    y: y + ny * (lip - inset),
    nx,
    ny,
  }));
  const face = { inset, bow: BOW, size: [width, height] as const };
  return {
    front: cap(outline, [mouth], thickness / 2, true, face),
    back: cap(outline, [mouth], -thickness / 2, false, face),
    rim: sweep(outline, profile),
    lining: sweep(opening, edgeProfile(thickness / 2, lip, 3), true),
  };
};

type Pictures = {
  front: HTMLImageElement | null;
  back: HTMLImageElement | null;
  logo: HTMLImageElement | null;
};

export const isDrawn = (card: LanyardCard) =>
  !card.frontImage && Boolean(card.logo || card.title || card.kicker || card.description);

const paintPicture = (
  canvas: HTMLCanvasElement,
  image: HTMLImageElement | null,
  { cardColor, imageFit, finish }: LanyardCard,
) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  layStock(ctx, width, height, cardColor, finish === "clear");
  if (!image) return;
  const fit = imageFit === "contain" ? Math.min : Math.max;
  const scale = fit(width / image.width, height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
};

/** A card's edge: its own colour, a touch towards grey so it shows. */
const edgeOf = (color: THREE.Color) => {
  const light = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722 > 0.2;
  return color.clone().lerp(new THREE.Color(light ? "#8f8a80" : "#8d8f98"), light ? 0.2 : 0.12);
};

export type CardParts = {
  group: THREE.Group;
  meshes: THREE.Mesh<THREE.BufferGeometry, Surface>[];
  /** Print both sides again. */
  paint: (card: LanyardCard, layout: CardLayout, pictures: Pictures) => void;
  /** Take a finish and the look's shading. */
  dress: (card: LanyardCard, s: LanyardSettings, gloss: THREE.Texture | null) => void;
  shape: (geometry: ReturnType<typeof buildCard>) => void;
  dispose: () => void;
};

export const createCard = (common: Shared, anisotropy: number): CardParts => {
  const sides = [0, 1].map(() => {
    const canvas = document.createElement("canvas");
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = anisotropy;
    const surface = createSurface(common, { map, toneMapped: false });
    return { canvas, map, surface };
  });
  const edge = createSurface(common, { toneMapped: false });
  const empty = new THREE.BufferGeometry();
  const meshes = [sides[0].surface, sides[1].surface, edge, edge].map((surface) => {
    const mesh = new THREE.Mesh(empty, surface);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  });
  const group = new THREE.Group();
  group.add(...meshes);

  return {
    group,
    meshes,
    paint(card, { width, height }, pictures) {
      const tall = Math.round((PRINT * height) / width);
      for (const { canvas, map } of sides)
        if (canvas.width !== PRINT || canvas.height !== tall) {
          canvas.width = PRINT;
          canvas.height = tall;
          map.dispose();
        }
      const [front, back] = sides;
      if (isDrawn(card)) {
        const face = { ...card, logo: pictures.logo, bare: card.finish === "clear" };
        paintCardFace(front.canvas, face, siteFont());
        if (pictures.back) paintPicture(back.canvas, pictures.back, card);
        else paintCardBack(back.canvas, face);
      } else {
        paintPicture(front.canvas, pictures.front, card);
        paintPicture(back.canvas, pictures.back ?? pictures.front, card);
      }
      for (const { map } of sides) map.needsUpdate = true;
    },
    dress(card, s, gloss) {
      const flat = s.shading === "flat";
      const { foil = 0, ...finish } = FINISHES[card.finish] ?? FINISHES.glossy;
      const color = new THREE.Color(card.cardColor);
      const plain = { metalness: 0, clearcoat: 0, clearcoatRoughness: 0, specularIntensity: 1, transparent: false };
      for (const surface of [...sides.map((side) => side.surface), edge]) {
        const was = surface.transparent;
        const coated = surface.clearcoat > 0;
        surface.setValues({ ...plain, ...finish });
        if (flat) surface.setValues({ metalness: 0, clearcoat: 0, specularIntensity: 0 });
        surface.envMap = gloss;
        if (surface.transparent !== was || coated !== surface.clearcoat > 0) surface.needsUpdate = true;
        surface.userData.foil.value = flat ? 0 : foil;
        surface.userData.stock.value.copy(color);
        surface.userData.lean.value = 0.5;
      }
      edge.color.copy(card.edgeColor ? new THREE.Color(card.edgeColor) : edgeOf(color));
      edge.opacity = card.finish === "clear" ? 0.75 : 1;
      edge.clearcoat = 0;
      edge.userData.foil.value = 0;
      edge.userData.lean.value = 0.9;
    },
    shape(geometry) {
      [geometry.front, geometry.back, geometry.rim, geometry.lining].forEach((part, index) => {
        meshes[index].geometry = part;
      });
    },
    dispose() {
      for (const { map, surface } of sides) {
        map.dispose();
        surface.dispose();
      }
      edge.dispose();
      empty.dispose();
    },
  };
};
