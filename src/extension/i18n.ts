// The page's language, for templates and plugins on the server and in the
// browser. Text a visitor reads comes in the page's language: the profile's
// text arrives already translated, and an extension's own wording (button
// labels, headings) is picked from dictionaries kept beside its code. Links
// inside the site keep the visitor in the language they are reading:
// `localizeHref` is for templates, which receive the page's
// `context.language`; a plugin's context has the `locale` only.
//
// Keep dictionaries out of client components: pick the words on the server
// and pass the strings down, so a page ships one language, not all of them.
import { localizeHref as localize } from "@/i18n/site";
import { pickMessages as pick } from "@/i18n/format";
import type { SiteLanguage } from "@/i18n/site";

/**
 * The dictionary for a locale from a set keyed by language: the exact tag
 * (`it-CH`), then language and script (`zh-Hant`), then the language (`it`,
 * `zh`) when it is written in the same script, then `en`, which every set
 * must have. So `zh` serves `zh-CN`, while `zh-TW` gets English until the set
 * has `zh-Hant`.
 */
export function pickMessages<T>(
  dictionaries: Readonly<Record<string, T>> & { en: T },
  locale: string,
): T {
  return pick(dictionaries, locale);
}

/**
 * An address of this site in `language`: `/blogs` becomes `/it/blogs` on the
 * Italian pages when that page exists in Italian, and stays as it is in the
 * default language, for assets and for addresses outside the site.
 */
export function localizeHref(href: string, language: SiteLanguage): string {
  return localize(href, language);
}
