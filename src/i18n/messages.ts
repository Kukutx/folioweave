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
};

export type CoreMessages = typeof en;

const it: CoreMessages = {
  languageMenu: "Lingua",
  roleIn: "{role}, {country}",
  siteNamePersonal: "Portfolio di {name}",
  notFoundTitle: "Pagina non trovata",
  notFoundDescription: "La pagina che cerchi non esiste o è stata spostata.",
};

const zh: CoreMessages = {
  languageMenu: "语言",
  roleIn: "{country} · {role}",
  siteNamePersonal: "{name}的作品集",
  notFoundTitle: "页面不存在",
  notFoundDescription: "你要找的页面不存在，或者已经换了地址。",
};

/**
 * The dictionary for a locale from a set keyed by language code: the exact
 * tag first (`zh-TW`), then the language (`zh`), then `en`.
 */
export function pickMessages<T>(
  dictionaries: Readonly<Record<string, T>> & { en: T },
  locale: string,
): T {
  const language = locale.split("-")[0].toLowerCase();
  return dictionaries[locale] ?? dictionaries[language] ?? dictionaries.en;
}

export const coreMessages = (locale: string) =>
  pickMessages<CoreMessages>({ en, it, zh }, locale);

/** Fills `{name}` placeholders. */
export function format(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? values[key] : match,
  );
}
