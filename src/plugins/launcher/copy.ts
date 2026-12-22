import { pickMessages } from "../../i18n/format.ts";

const copy = {
  en: {
    label: "Tools",
    open: "Open %s",
    close: "Close %s",
    home: "Home",
    external: "opens in a new tab",
  },
  it: {
    label: "Strumenti",
    open: "Apri %s",
    close: "Chiudi %s",
    home: "Home",
    external: "si apre in una nuova scheda",
  },
  zh: {
    label: "工具",
    open: "打开%s",
    close: "关闭%s",
    home: "首页",
    external: "在新标签页打开",
  },
} as const;

export type LauncherCopy = (typeof copy)[keyof typeof copy];

export function launcherCopy(locale: string): LauncherCopy {
  return pickMessages<LauncherCopy>(copy, locale);
}
