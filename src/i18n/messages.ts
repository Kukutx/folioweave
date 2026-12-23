import { pickMessages } from "./format";

/**
 * Wording the core itself shows (not the author's content, which comes from
 * the profile and its translations). One dictionary per language; a language
 * without one falls back to English. Templates keep their own wording next to
 * their code and pick it with `pickMessages`.
 */
const en = {
  /** Accessible name of the language menu. */
  languageMenu: "Language",
  /** Site title part when the profile sets no `seo.title`. */
  roleIn: "{role} in {country}",
  siteNamePersonal: "{name} Portfolio",
  notFoundTitle: "Page Not Found",
  notFoundDescription: "The requested page could not be found.",
  /** The core 404 page, for templates without their own. */
  notFoundHeading: "This page wandered off.",
  notFoundCopy:
    "The link may be outdated, or the page may have moved somewhere else.",
  viewWork: "View work",
  /** What a page that failed says (components/system/error-view.tsx). */
  errorPageTitle: "Something went wrong",
  errorTitle: "The site needs another try.",
  errorDescription:
    "An error kept this page from loading. Try again: the address stays the same.",
  retry: "Try again",
  /** In place of a plugin that failed (core/plugin-boundary.tsx). */
  partFailed: "This part could not be shown.",
  backHome: "Back home",
};

export type CoreMessages = typeof en;

const it: CoreMessages = {
  languageMenu: "Lingua",
  roleIn: "{role}, {country}",
  siteNamePersonal: "Portfolio di {name}",
  notFoundTitle: "Pagina non trovata",
  notFoundDescription: "La pagina che cerchi non esiste o è stata spostata.",
  notFoundHeading: "Questa pagina non c'è.",
  notFoundCopy:
    "Il link potrebbe essere vecchio, oppure la pagina è stata spostata.",
  viewWork: "Vedi i progetti",
  errorPageTitle: "Si è verificato un errore",
  errorTitle: "Il sito non si è caricato correttamente.",
  errorDescription:
    "Un errore ha interrotto il caricamento della pagina. Riprova: l'indirizzo resta lo stesso.",
  retry: "Riprova",
  partFailed: "Questa parte non è stata caricata.",
  backHome: "Torna alla home",
};

const zh: CoreMessages = {
  languageMenu: "语言",
  roleIn: "{country} · {role}",
  siteNamePersonal: "{name}的作品集",
  notFoundTitle: "页面不存在",
  notFoundDescription: "你要找的页面不存在，或者已经换了地址。",
  notFoundHeading: "这个页面找不到了。",
  notFoundCopy: "链接可能已经过期，或者页面换了地址。",
  viewWork: "看看作品",
  errorPageTitle: "出错了",
  errorTitle: "网站没能正常加载。",
  errorDescription: "页面加载时出了错。点重试会重新加载，当前地址不变。",
  retry: "重试",
  partFailed: "这一部分没能显示出来。",
  backHome: "返回首页",
};

export { format, pickMessages } from "./format";

export const coreMessages = (locale: string) =>
  pickMessages<CoreMessages>({ en, it, zh }, locale);
