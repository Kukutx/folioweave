// Generated from manifest.json by scripts/plugin-contracts.mjs. Do not edit.

export type Color = string;

export interface BadgeOptions {
  /**
   * Accessible name of the open badge; defaults to a localised “Badge”.
   */
  label?: string;
  /**
   * The style of the whole badge: materials, metal, light, shadow and backdrop. Any option below replaces the look's own choice. studio: satin metal and woven cloth. clay: thick matte plastic. ink: drawn, with outlines and a hard shadow. noir: leather and gold in the dark. craft: paper, cord and a brass ring. prism: foil and satin.
   */
  look?: "studio" | "clay" | "ink" | "noir" | "craft" | "prism";
  /**
   * site takes the strap, outline and backdrop colours from the template (--fw-accent, --fw-text, --fw-surface), so the badge matches any of them.
   */
  colors?: "look" | "site";
  /**
   * real is lit like the material; flat is drawn in even tones; the look's when omitted.
   */
  shading?: "real" | "flat";
  /**
   * The cards on the hook, front to back: pictures (frontImage, backImage), or a face drawn from logo, title, kicker and description.
   *
   * @minItems 1
   * @maxItems 6
   */
  cards?:
    | [BadgeCard]
    | [BadgeCard, BadgeCard]
    | [BadgeCard, BadgeCard, BadgeCard]
    | [BadgeCard, BadgeCard, BadgeCard, BadgeCard]
    | [BadgeCard, BadgeCard, BadgeCard, BadgeCard, BadgeCard]
    | [BadgeCard, BadgeCard, BadgeCard, BadgeCard, BadgeCard, BadgeCard];
  orientation?: "portrait" | "landscape";
  /**
   * Roundness of the card's corners, 0 to 1; the look's when omitted.
   */
  cornerRadius?: number;
  /**
   * Thickness of the cards, 1 being a plastic card; the look's when omitted.
   */
  cardThickness?: number;
  /**
   * Card height as a share of the view's height.
   */
  size?: number;
  /**
   * Where the strap hangs from across the view.
   */
  anchor?: "left" | "center" | "right";
  /**
   * How far down the card hangs, 0 to 1.
   */
  strapLength?: number;
  /**
   * woven, satin, stitched leather, soft smooth silicone, a braided cord or a ball chain; the look's when omitted.
   */
  strapMaterial?: "woven" | "satin" | "leather" | "soft" | "cord" | "chain";
  /**
   * Picture printed along the strap, repeated.
   */
  strapImage?: string;
  /**
   * Words printed along the strap, repeated, in the page's font.
   */
  strapText?: string;
  /**
   * The strap's colour; the look's when omitted.
   */
  strapColor?: string;
  strapWidth?: number;
  /**
   * v: two bands that meet at the sleeve, as worn round the neck. single: one band.
   */
  strapStyle?: "v" | "single";
  /**
   * How fast the two bands of a v part above the sleeve.
   */
  strapSpread?: number;
  /**
   * clasp: sleeve, ring and swivel clasp through a round hole. ring: clamp and ring through a slot; the look's when omitted.
   */
  hardware?: "clasp" | "ring";
  /**
   * The sleeve's metal, or black or white paint; the clasp is a darker cast of it; the look's when omitted.
   */
  metal?: "silver" | "gold" | "rose" | "graphite" | "black" | "white";
  /**
   * Replaces the metal's own colour on the open badge.
   */
  metalColor?: string;
  /**
   * A drawn line round every part, 0 for none; the look's when omitted.
   */
  outline?: number;
  /**
   * The line's colour; the look's when omitted.
   */
  outlineColor?: string;
  /**
   * Where the light comes from: -90 left, 0 above, 90 right. Highlights and shadows follow it.
   */
  lightAngle?: number;
  /**
   * 0 is a dark room with one lamp, 1 an even white tent; the look's when omitted.
   */
  lightSoftness?: number;
  gravity?: number;
  /**
   * How quickly the swing settles.
   */
  damping?: number;
  /**
   * How much the strap stretches.
   */
  elasticity?: number;
  /**
   * A slow drift of air; off for visitors who ask for less motion.
   */
  breeze?: number;
  /**
   * Cards can be dragged, thrown, tapped to flip and brought forward.
   */
  interactive?: boolean;
  /**
   * The cards come in when the badge opens.
   */
  intro?: boolean;
  /**
   * top: they drop in and fan out. left, right: they swing in from that side.
   */
  introFrom?: "top" | "left" | "right";
  /**
   * A shadow on the surface behind, sharper the closer the cards hang to it.
   */
  shadow?: boolean;
  /**
   * How dark it is; the look's when omitted.
   */
  shadowStrength?: number;
  /**
   * 0 is a hard edge; the look's when omitted.
   */
  shadowSoftness?: number;
  /**
   * Its colour; the look's when omitted.
   */
  shadowColor?: string;
  trigger?: {
    /**
     * Pages that show the small badge hanging from the top edge; #badge links open the badge on every page.
     */
    show?: "home" | "all" | "none";
    side?: "right" | "left";
    /**
     * Accessible name of the small badge; defaults to a localised “Open badge”.
     */
    label?: string;
    /**
     * Extra strap length in pixels, to hang the small badge lower.
     */
    offsetTop?: number;
  };
  /**
   * What dims the page behind the open badge; the look's when omitted.
   */
  backdrop?: {
    color?: Color;
    opacity?: number;
    /**
     * Blur of the page behind, in pixels.
     */
    blur?: number;
  };
  /**
   * Replaces the built-in English or Chinese wording.
   */
  copy?: {
    open?: string;
    close?: string;
    hint?: string;
  };
}
export interface BadgeCard {
  /**
   * Picture printed on the front, drawn over cardColor.
   */
  frontImage?: string;
  /**
   * Picture printed on the back; the front's picture when omitted.
   */
  backImage?: string;
  /**
   * What the card says, read to screen readers.
   */
  alt?: string;
  /**
   * Colours of a face drawn from text, and the card's colour unless cardColor is set.
   */
  theme?: "light" | "dark";
  /**
   * Mark in the roundel of a face drawn from text.
   */
  logo?: string;
  /**
   * Without a frontImage, the face is drawn: a roundel with the logo over a grid, then title, kicker and description.
   */
  title?: string;
  /**
   * Short line in monospace capitals under the title.
   */
  kicker?: string;
  description?: string;
  imageFit?: "cover" | "contain";
  /**
   * The card's colour; white, or near black for the dark theme, when omitted.
   */
  cardColor?: string;
  /**
   * What the card is made of; the look's when omitted. clear is see-through plastic with the print on it.
   */
  finish?: "glossy" | "matte" | "paper" | "holographic" | "metallic" | "clear";
  /**
   * The card's edge; its colour, a little greyer, when omitted.
   */
  edgeColor?: string;
  /**
   * Printed behind the roundel of a face drawn from text.
   */
  pattern?: "grid" | "dots" | "lines" | "waves" | "none";
  /**
   * Text of a face drawn from text; the theme's when omitted.
   */
  textColor?: string;
  /**
   * Tints the pattern and the kicker of a face drawn from text.
   */
  accentColor?: string;
}

export const optionDefaults = {
  look: "studio",
  colors: "look",
  cards: [{}],
  orientation: "portrait",
  size: 0.4,
  anchor: "center",
  strapLength: 1,
  strapWidth: 0.65,
  strapStyle: "v",
  strapSpread: 0.23,
  lightAngle: -35,
  gravity: 1,
  damping: 0.5,
  elasticity: 0.5,
  breeze: 0.5,
  interactive: true,
  intro: true,
  introFrom: "top",
  shadow: true,
  trigger: { show: "home", side: "right" },
  backdrop: {},
} satisfies Partial<BadgeOptions>;
