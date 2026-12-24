import { LOOKS, type LanyardCard, type LanyardSettings } from "./lanyard/looks.ts";
import {
  optionDefaults,
  type BadgeCard,
  type BadgeOptions,
} from "./options.generated.ts";

export type Card = LanyardCard & Pick<BadgeCard, "alt">;

export type BadgeSettings = {
  label?: string;
  scene: Omit<LanyardSettings, "cards"> & { cards: Card[] };
  trigger: Required<Pick<NonNullable<BadgeOptions["trigger"]>, "show" | "side">> & {
    label?: string;
    offsetTop?: number;
  };
  backdrop: Required<NonNullable<BadgeOptions["backdrop"]>>;
  copy: NonNullable<BadgeOptions["copy"]>;
  /** What takes the template's colours, once the page can be read. */
  follows?: { strap: boolean; outline: boolean; backdrop: boolean };
};

/** A card's defaults; the manifest's item schema holds the same values (a
 * test keeps them in step). Its finish is the look's. */
export const cardDefaults = {
  imageFit: "cover",
  theme: "light",
  pattern: "grid",
} as const;

/** A card's colour when the author sets none: its theme's. */
export const themeColors = { light: "#ffffff", dark: "#141416" } as const;

const {
  look: defaultLook,
  colors: defaultColors,
  cards: defaultCards,
  trigger: defaultTrigger,
  backdrop: defaultBackdrop,
  ...sceneDefaults
} = optionDefaults;

/**
 * Options as authored, completed with every default; what the author leaves
 * open is the look's. Runs on the server, so the browser receives one look
 * and not all of them.
 */
export function badgeSettings(options: Partial<BadgeOptions>): BadgeSettings {
  const {
    label,
    look = defaultLook,
    colors = defaultColors,
    cards = defaultCards as BadgeCard[],
    trigger,
    backdrop,
    copy,
    ...scene
  } = options;
  const { finish, backdrop: lookBackdrop, ...lookScene } = LOOKS[look];
  return {
    label,
    scene: {
      ...lookScene,
      ...sceneDefaults,
      ...scene,
      cards: cards.map((card) => {
        const filled = { ...cardDefaults, finish, ...card };
        return { ...filled, cardColor: card.cardColor ?? themeColors[filled.theme] };
      }),
    },
    trigger: { ...defaultTrigger, ...trigger },
    backdrop: { ...lookBackdrop, ...defaultBackdrop, ...backdrop },
    copy: { ...copy },
    ...(colors === "site" && {
      follows: {
        strap: !scene.strapColor,
        outline: !scene.outlineColor,
        backdrop: !backdrop?.color,
      },
    }),
  };
}
