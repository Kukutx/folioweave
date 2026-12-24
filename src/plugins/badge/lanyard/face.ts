/*
 * Card faces drawn from text: a light or dark card with a printed pattern
 * behind a hexagonal roundel holding a logo, and under it a title, a
 * monospace kicker and a short description. The card's width is the unit of
 * every proportion.
 *
 * Plain 2D canvas, no 3D: the small badge on the page draws with it too.
 */

export type FaceTheme = "light" | "dark";
export type FacePattern = "grid" | "dots" | "lines" | "waves" | "none";

export type CardFace = {
  theme: FaceTheme;
  /** Drawn behind the roundel; `grid` unless set. */
  pattern?: FacePattern;
  /** The card's own colour; the other tones follow from it. */
  cardColor?: string;
  textColor?: string;
  /** Tints the pattern and the kicker. */
  accentColor?: string;
  logo?: HTMLImageElement | null;
  /** Printed on clear plastic: only the print covers what is behind. */
  bare?: boolean;
  title?: string;
  kicker?: string;
  description?: string;
};

const THEMES = {
  light: {
    card: "#ffffff",
    panel: "#f8f8fa",
    grid: "#d9d9df",
    roundel: "#ffffff",
    roundelEdge: "rgba(16, 18, 27, 0.08)",
    title: "#111114",
    kicker: "#6f6f75",
    text: "#6a6a70",
  },
  dark: {
    card: "#141416",
    panel: "#18181b",
    grid: "#2f2f35",
    roundel: "#222226",
    roundelEdge: "rgba(255, 255, 255, 0.08)",
    title: "#f3f3f5",
    kicker: "#8d8d94",
    text: "#a2a2a9",
  },
} as const;

type Palette = { [Tone in keyof (typeof THEMES)["light"]]: string };

/** `a` with a share of `b`, both #rrggbb. */
const blend = (a: string, b: string, share: number) => {
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) =>
      Math.round(channel(a, at) * (1 - share) + channel(b, at) * share)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

/** A face's tones: its theme's, or mixed from the colours the author set. */
const paletteOf = ({ theme, cardColor, textColor, accentColor }: CardFace): Palette => {
  const base = THEMES[theme];
  const card = cardColor ?? base.card;
  const own = card.toLowerCase() !== base.card;
  if (!own && !textColor && !accentColor) return base;
  const title = textColor ?? base.title;
  return {
    ...base,
    card,
    title,
    panel: own ? blend(card, title, 0.05) : base.panel,
    grid: accentColor
      ? blend(card, accentColor, 0.4)
      : own || textColor
        ? blend(card, title, 0.2)
        : base.grid,
    roundel: own ? blend(card, "#ffffff", theme === "dark" ? 0.07 : 0.6) : base.roundel,
    kicker: accentColor ?? (own || textColor ? blend(card, title, 0.62) : base.kicker),
    text: own || textColor ? blend(card, title, 0.68) : base.text,
  };
};

const LAYOUT = {
  /** Height of the grid panel, as a share of the card's height. */
  panel: 0.48,
  /** Grid cell, dash and gap, as shares of the card's width. */
  cell: 0.094,
  dash: 0.006,
  gap: 0.009,
  /** Roundel: centre as a share of the card's height, size of the width. */
  roundelY: 0.252,
  roundel: 0.34,
  logo: 0.74,
  /** An app icon (a picture without transparent corners) is drawn as a
   * rounded tile, small enough for its corners to stay in the roundel. */
  tile: 0.58,
  tileRadius: 0.225,
  /** Text block: left inset, and the baselines as shares of the height. */
  inset: 0.072,
  titleY: 0.585,
  title: 0.078,
  kickerY: 0.655,
  kicker: 0.048,
  textY: 0.735,
  text: 0.054,
  leading: 1.32,
};

const MONO = 'ui-monospace, "SFMono-Regular", "Cascadia Mono", Consolas, Menlo, monospace';

/** The page's own type, so the cards match the site. */
export function siteFont() {
  if (typeof document === "undefined") return "system-ui, sans-serif";
  return getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
}

function hexagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  // A hexagon with rounded corners, pointing up and down.
  const r = size / 2;
  const corner = r * 0.2;
  const points = Array.from({ length: 6 }, (_, i) => {
    const angle = Math.PI / 2 + (i * Math.PI) / 3;
    return [cx + r * Math.cos(angle), cy - r * Math.sin(angle)] as const;
  });
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % 6];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    const [x2, y2] = points[(i + 1) % 6];
    const [x3, y3] = points[(i + 2) % 6];
    ctx.arcTo(x2, y2, (x2 + x3) / 2, (y2 + y3) / 2, corner);
  }
  ctx.closePath();
}

const tiles = new WeakMap<HTMLImageElement, boolean>();

/** Whether a logo is about square and fills its corners, as an app icon does,
 * rather than a cut-out mark or a wordmark. Unreadable pictures (another
 * origin) count as marks. */
function isTile(logo: HTMLImageElement) {
  const known = tiles.get(logo);
  if (known !== undefined) return known;
  let filled = false;
  const ratio = logo.width / logo.height;
  if (ratio > 0.8 && ratio < 1.25) try {
    const side = 16;
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(logo, 0, 0, side, side);
      const { data } = ctx.getImageData(0, 0, side, side);
      const last = side - 1;
      filled = [0, last, last * side, last * side + last].every(
        (pixel) => data[pixel * 4 + 3] > 250,
      );
    }
  } catch {
    // Keep it a mark.
  }
  tiles.set(logo, filled);
  return filled;
}

/** Draw a logo centred in a box: a mark as it is, an app icon as a rounded
 * tile with a hairline, so its background never shows as a bare square. */
function drawLogo(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  cx: number,
  cy: number,
  box: number,
  edge: string,
) {
  const scale = Math.min(box / logo.width, box / logo.height);
  const w = logo.width * scale;
  const h = logo.height * scale;
  const x = cx - w / 2;
  const y = cy - h / 2;
  if (!isTile(logo) || typeof ctx.roundRect !== "function") {
    ctx.drawImage(logo, x, y, w, h);
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(w, h) * LAYOUT.tileRadius);
  ctx.save();
  ctx.clip();
  ctx.drawImage(logo, x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1, box * 0.012);
  ctx.stroke();
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  pattern: Exclude<FacePattern, "none">,
  w: number,
  panel: number,
  unit: number,
  tone: Palette,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, panel);
  ctx.clip();
  ctx.strokeStyle = tone.grid;
  ctx.fillStyle = tone.grid;
  ctx.lineWidth = Math.max(1, unit * 0.0028);
  const cell = unit * LAYOUT.cell;
  const offset = (w / 2) % cell;
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  if (pattern === "grid") {
    ctx.setLineDash([unit * LAYOUT.dash, unit * LAYOUT.gap]);
    for (let x = offset; x < w; x += cell) line(x, 0, x, panel);
    for (let y = cell * 0.6; y < panel; y += cell) line(0, y, w, y);
  } else if (pattern === "dots") {
    const step = cell * 0.5;
    for (let x = offset % step; x < w; x += step)
      for (let y = step * 0.6; y < panel; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.6, unit * 0.0042), 0, Math.PI * 2);
        ctx.fill();
      }
  } else if (pattern === "lines") {
    const step = cell * 0.42;
    for (let x = -panel; x < w; x += step) line(x, panel, x + panel, 0);
  } else {
    const step = cell * 0.34;
    for (let y = -step * 4; y < panel + step * 4; y += step) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += w / 48) {
        const lift =
          Math.sin(x / (unit * 0.13) + y / (unit * 0.21)) * cell * 0.34 +
          Math.sin(x / (unit * 0.29) - y / (unit * 0.12)) * cell * 0.42;
        if (x) ctx.lineTo(x, y + lift);
        else ctx.moveTo(x, y + lift);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The bare card: its colour, or a tint of it on clear plastic. */
export function layStock(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string,
  bare = false,
) {
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = bare ? 0.6 : 1;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
}

/** Paint the front of a card. */
export function paintCardFace(
  canvas: HTMLCanvasElement,
  face: CardFace,
  font = siteFont(),
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const theme = paletteOf(face);
  // Sizes follow the width, or the height where the card is wide.
  const unit = Math.min(w, h * 0.9);
  ctx.save();
  layStock(ctx, w, h, theme.card, face.bare);

  // The printed panel; on clear plastic its lines alone.
  const pattern = face.pattern ?? "grid";
  if (pattern !== "none") {
    if (!face.bare) {
      ctx.fillStyle = theme.panel;
      ctx.fillRect(0, 0, w, h * LAYOUT.panel);
    }
    drawPattern(ctx, pattern, w, h * LAYOUT.panel, unit, theme);
  }

  // The roundel and its logo.
  const cx = w / 2;
  const cy = h * LAYOUT.roundelY;
  const size = unit * LAYOUT.roundel;
  ctx.save();
  ctx.shadowColor = "rgba(16, 18, 27, 0.08)";
  ctx.shadowBlur = unit * 0.03;
  ctx.shadowOffsetY = unit * 0.006;
  hexagon(ctx, cx, cy, size);
  ctx.fillStyle = theme.roundel;
  ctx.fill();
  ctx.restore();
  hexagon(ctx, cx, cy, size);
  ctx.strokeStyle = theme.roundelEdge;
  ctx.lineWidth = Math.max(1, unit * 0.002);
  ctx.setLineDash([]);
  ctx.stroke();
  if (face.logo)
    drawLogo(
      ctx,
      face.logo,
      cx,
      cy,
      size * (isTile(face.logo) ? LAYOUT.tile : LAYOUT.logo),
      theme.roundelEdge,
    );

  // The text.
  const left = unit * LAYOUT.inset;
  const room = w - left * 2;
  ctx.textBaseline = "alphabetic";
  if (face.title) {
    ctx.fillStyle = theme.title;
    ctx.font = `600 ${unit * LAYOUT.title}px ${font}`;
    ctx.fillText(face.title, left, h * LAYOUT.titleY, room);
  }
  if (face.kicker) {
    ctx.fillStyle = theme.kicker;
    ctx.font = `500 ${unit * LAYOUT.kicker}px ${MONO}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${unit * LAYOUT.kicker * 0.08}px`;
    ctx.fillText(face.kicker.toUpperCase(), left, h * LAYOUT.kickerY, room);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  }
  if (face.description) {
    ctx.fillStyle = theme.text;
    const size = unit * LAYOUT.text;
    ctx.font = `400 ${size}px ${font}`;
    wrap(ctx, face.description, room)
      .slice(0, 4)
      .forEach((line, index) =>
        ctx.fillText(line, left, h * LAYOUT.textY + index * size * LAYOUT.leading, room),
      );
  }
  ctx.restore();
}

/** Paint the back of a card drawn from text: its colour with the logo. */
export function paintCardBack(canvas: HTMLCanvasElement, face: CardFace) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const theme = paletteOf(face);
  layStock(ctx, w, h, theme.card, face.bare);
  if (face.logo)
    drawLogo(ctx, face.logo, w / 2, h / 2, Math.min(w, h) * 0.32, theme.roundelEdge);
}
