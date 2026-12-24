import type { FacePattern, FaceTheme } from "./face.ts";

/*
 * What a lanyard can look like, as data: the settings the scene takes, the
 * named looks that fill them in, and the metals, finishes and straps they
 * choose from. A new look, metal or finish is one more entry here.
 */

export type Finish =
  | "glossy"
  | "matte"
  | "paper"
  | "holographic"
  | "metallic"
  | "clear";
export type Metal = "silver" | "gold" | "rose" | "graphite" | "black" | "white";
export type StrapMaterial = "woven" | "satin" | "leather" | "soft" | "cord" | "chain";

/**
 * A card is its front and back pictures on a card of `cardColor`; without
 * pictures, a face drawn from `logo`, `title`, `kicker` and `description`;
 * with neither, plain `cardColor`.
 */
export type LanyardCard = {
  frontImage?: string;
  backImage?: string;
  imageFit: "cover" | "contain";
  cardColor: string;
  edgeColor?: string;
  finish: Finish;
  theme: FaceTheme;
  pattern: FacePattern;
  textColor?: string;
  accentColor?: string;
  logo?: string;
  title?: string;
  kicker?: string;
  description?: string;
};

/** The parts of a lanyard a look decides unless the author does. */
export type LookSettings = {
  /** `real` is lit like the material; `flat` is drawn, in even tones. */
  shading: "real" | "flat";
  finish: Finish;
  /** The card's colour by its theme. */
  paper: { light: string; dark: string };
  cornerRadius: number;
  /** 1 is a plastic card. */
  cardThickness: number;
  strapMaterial: StrapMaterial;
  strapColor: string;
  hardware: "clasp" | "ring";
  metal: Metal;
  /** Line round every part, 0 for none. */
  outline: number;
  outlineColor: string;
  /** Strength and evenness of the light: 0 is dramatic, 1 is a light tent. */
  lightSoftness: number;
  shadowStrength: number;
  shadowSoftness: number;
  shadowColor: string;
  backdrop: { color: string; opacity: number; blur: number };
};

export type LanyardSettings = Omit<LookSettings, "finish" | "paper" | "backdrop"> & {
  /** Front to back; at least one. */
  cards: LanyardCard[];
  orientation: "portrait" | "landscape";
  size: number;
  anchor: "left" | "center" | "right";
  strapLength: number;
  strapImage?: string;
  /** Words printed along the strap, repeated. */
  strapText?: string;
  strapWidth: number;
  /** One band, or two that meet at the sleeve. */
  strapStyle: "single" | "v";
  /** How fast the two bands of a V part above the sleeve (width per height). */
  strapSpread: number;
  /** Replaces the metal's own colour. */
  metalColor?: string;
  /** Where the light comes from: -90 left, 0 above, 90 right. */
  lightAngle: number;
  gravity: number;
  damping: number;
  elasticity: number;
  breeze: number;
  interactive: boolean;
  intro: boolean;
  introFrom: "top" | "left" | "right";
  /** A shadow on the surface behind the strap and cards. */
  shadow: boolean;
};

export const LOOKS = {
  /** Satin metal and a woven strap under soft light, as photographed. */
  studio: {
    shading: "real",
    finish: "glossy",
    paper: { light: "#ffffff", dark: "#141416" },
    cornerRadius: 0.155,
    cardThickness: 1,
    strapMaterial: "woven",
    strapColor: "#6d6d6d",
    hardware: "clasp",
    metal: "silver",
    outline: 0,
    outlineColor: "#15161a",
    lightSoftness: 0.6,
    shadowStrength: 0.34,
    shadowSoftness: 0.5,
    shadowColor: "#33436b",
    backdrop: { color: "#dbe6f7", opacity: 0.8, blur: 14 },
  },
  /** Thick rounded shapes in matte plastic. */
  clay: {
    shading: "real",
    finish: "matte",
    paper: { light: "#fffaf4", dark: "#40332d" },
    cornerRadius: 0.62,
    cardThickness: 3.2,
    strapMaterial: "soft",
    strapColor: "#f0957a",
    hardware: "clasp",
    metal: "white",
    outline: 0,
    outlineColor: "#3b2f2b",
    lightSoftness: 1,
    shadowStrength: 0.3,
    shadowSoftness: 0.9,
    shadowColor: "#8a5a48",
    backdrop: { color: "#f6ebe2", opacity: 0.88, blur: 16 },
  },
  /** Drawn: even tones, an ink line and a hard shadow. */
  ink: {
    shading: "flat",
    finish: "matte",
    paper: { light: "#ffffff", dark: "#15161a" },
    cornerRadius: 0.2,
    cardThickness: 1.6,
    strapMaterial: "soft",
    strapColor: "#ff6a3d",
    hardware: "clasp",
    metal: "white",
    outline: 0.5,
    outlineColor: "#15161a",
    lightSoftness: 0.6,
    shadowStrength: 1,
    shadowSoftness: 0,
    shadowColor: "#f0b44c",
    backdrop: { color: "#fff1cf", opacity: 0.95, blur: 4 },
  },
  /** Leather and black metal in a dark room. */
  noir: {
    shading: "real",
    finish: "matte",
    paper: { light: "#efe6d6", dark: "#1b1b1f" },
    cornerRadius: 0.12,
    cardThickness: 1.2,
    strapMaterial: "leather",
    strapColor: "#2b211c",
    hardware: "clasp",
    metal: "gold",
    outline: 0,
    outlineColor: "#000000",
    lightSoftness: 0.15,
    shadowStrength: 0.7,
    shadowSoftness: 0.65,
    shadowColor: "#000000",
    backdrop: { color: "#14161c", opacity: 0.86, blur: 18 },
  },
  /** A swing tag: paper, string and a brass ring. */
  craft: {
    shading: "real",
    finish: "paper",
    paper: { light: "#f5e8cf", dark: "#3d3126" },
    cornerRadius: 0.1,
    cardThickness: 0.8,
    strapMaterial: "cord",
    strapColor: "#a9875a",
    hardware: "ring",
    metal: "gold",
    outline: 0,
    outlineColor: "#3c2f20",
    lightSoftness: 0.75,
    shadowStrength: 0.36,
    shadowSoftness: 0.4,
    shadowColor: "#5e4526",
    backdrop: { color: "#f1e8d9", opacity: 0.88, blur: 14 },
  },
  /** Foil cards and satin in coloured light. */
  prism: {
    shading: "real",
    finish: "holographic",
    paper: { light: "#ffffff", dark: "#141416" },
    cornerRadius: 0.24,
    cardThickness: 1,
    strapMaterial: "satin",
    strapColor: "#7c6cf2",
    hardware: "clasp",
    metal: "silver",
    outline: 0,
    outlineColor: "#1d1740",
    lightSoftness: 0.4,
    shadowStrength: 0.34,
    shadowSoftness: 0.6,
    shadowColor: "#4a3aa8",
    backdrop: { color: "#e8e4ff", opacity: 0.82, blur: 18 },
  },
} as const satisfies Record<string, LookSettings>;

export type Look = keyof typeof LOOKS;
