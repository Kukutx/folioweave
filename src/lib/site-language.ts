import { messageLanguage } from "../i18n/format.ts";

/** The interface languages the business plugins ship copy for. */
export type SiteLanguage = "en" | "it" | "zh";

const LANGUAGES: readonly SiteLanguage[] = ["en", "it", "zh"];

/** The plugin copy for a BCP 47 site locale, chosen like every other
 * dictionary (`messageLanguage`): Italian for it-*, Simplified Chinese for
 * zh-CN and zh-SG, English otherwise, including Traditional Chinese. Options
 * can still replace every string. */
export function siteLanguage(locale: string): SiteLanguage {
  return messageLanguage(locale, LANGUAGES);
}

/** A list in the site's language, such as "maps and videos". */
export function listOf(items: readonly string[], locale: string) {
  try {
    return new Intl.ListFormat(locale, {
      style: "long",
      type: "conjunction",
    }).format(items);
  } catch {
    return items.join(", ");
  }
}
