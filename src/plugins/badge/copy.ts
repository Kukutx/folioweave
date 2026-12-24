import { pickMessages } from "../../i18n/format.ts";

const copy = {
  en: {
    open: "Open badge",
    close: "Close badge",
    hint: "Drag, throw or tap to flip",
    hintStill: "Tap to flip",
    hintBehind: "tap a card behind to bring it forward",
    join: "; ",
    dialog: "Badge",
    cards: "Badge",
    flip: "Press Enter to flip, the arrow keys to swing or change cards",
  },
  it: {
    open: "Apri il badge",
    close: "Chiudi il badge",
    hint: "Trascinalo, lancialo o toccalo per girarlo",
    hintStill: "Tocca per girarlo",
    hintBehind: "tocca quello dietro per portarlo avanti",
    join: "; ",
    dialog: "Badge",
    cards: "Badge",
    flip: "Premi Invio per girarlo, le frecce per farlo oscillare o cambiare tesserino",
  },
  zh: {
    open: "打开工牌",
    close: "关闭工牌",
    hint: "拖动、甩动，点一下翻面",
    hintStill: "点一下翻面",
    hintBehind: "点后面的卡换到前面",
    join: "，",
    dialog: "工牌",
    cards: "工牌",
    flip: "按回车键翻面，方向键摆动或换卡",
  },
};

export type BadgeCopy = (typeof copy)["en"];

/** Wording for the visitor's locale; options may replace the main strings. */
export function badgeCopy(
  locale: string,
  overrides: Partial<Pick<BadgeCopy, "open" | "close" | "hint">> = {},
): BadgeCopy {
  const base = pickMessages<BadgeCopy>(copy, locale);
  return { ...base, ...overrides };
}
