import { pickMessages } from "../../i18n/format.ts";

const copy = {
  en: {
    open: "Open badge",
    close: "Close badge",
    hint: "Drag, throw or tap to flip",
    hintStill: "Tap to flip",
    hintCards: "Drag, throw, tap to flip or swap",
    hintCardsStill: "Tap to flip or swap",
    dialog: "Badge",
    cards: "Badge",
    flip: "Press Enter to flip, the arrow keys to swing or change cards",
  },
  it: {
    open: "Apri il badge",
    close: "Chiudi il badge",
    hint: "Trascinalo, lancialo o toccalo per girarlo",
    hintStill: "Tocca per girarlo",
    hintCards: "Trascina, lancia, tocca per girare o scambiare",
    hintCardsStill: "Tocca per girare o scambiare",
    dialog: "Badge",
    cards: "Badge",
    flip: "Premi Invio per girarlo, le frecce per farlo oscillare o cambiare tesserino",
  },
  zh: {
    open: "打开工牌",
    close: "关闭工牌",
    hint: "拖动、甩动，点一下翻面",
    hintStill: "点一下翻面",
    hintCards: "拖动、甩动，点前面翻面，点后面换卡",
    hintCardsStill: "点前面翻面，点后面换卡",
    dialog: "工牌",
    cards: "工牌",
    flip: "按回车键翻面，方向键摆动或换卡",
  },
};

type Wording = (typeof copy)["en"];
export type BadgeCopy = Omit<Wording, "hintCards" | "hintCardsStill">;

/** Wording for the visitor's locale and the cards, read out by their `alt`;
 * options may replace the main strings. */
export function badgeCopy(
  locale: string,
  overrides: Partial<Pick<BadgeCopy, "open" | "close" | "hint">> = {},
  cards: readonly { alt?: string }[] = [],
): BadgeCopy {
  const { hintCards, hintCardsStill, ...base } = pickMessages<Wording>(copy, locale);
  return {
    ...base,
    cards: cards.flatMap(({ alt }) => alt || []).join(". ") || base.cards,
    ...(cards.length > 1 && { hint: hintCards, hintStill: hintCardsStill }),
    ...overrides,
    ...(overrides.hint && { hintStill: overrides.hint }),
  };
}
