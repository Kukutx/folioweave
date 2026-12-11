/**
 * Message helpers safe for client code: they carry no dictionary, so a client
 * component that formats a message it received ships no other language.
 */

/** Fills `{name}` placeholders. */
export function format(
  template: string,
  values: Readonly<Record<string, string | number>>,
) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : match,
  );
}

/** A locale's language and script, or null for a malformed tag. */
function languageAndScript(locale: string) {
  try {
    const { language, script } = new Intl.Locale(
      locale.replaceAll("_", "-"),
    ).maximize();
    return { language, script };
  } catch {
    return null;
  }
}

/**
 * Which of the available dictionaries, keyed by language code, serves a
 * locale: the exact tag first (`it-CH`), then the language and script
 * (`zh-Hant`), then the language (`it`, `zh`) when it is written in the same
 * script, then `en`. So `zh` (Simplified) serves `zh-CN` and `zh-SG`, while
 * `zh-TW` and `zh-HK` get English until a `zh-Hant` dictionary exists.
 */
export function messageLanguage<K extends string>(
  locale: string,
  available: readonly K[],
): K | "en" {
  const has = (key: string): key is K => available.includes(key as K);
  if (has(locale)) return locale;
  const tag = languageAndScript(locale);
  if (!tag) return "en";
  const scripted = `${tag.language}-${tag.script}`;
  if (has(scripted)) return scripted;
  if (
    has(tag.language) &&
    languageAndScript(tag.language)?.script === tag.script
  )
    return tag.language;
  return "en";
}

/** The dictionary for a locale; see `messageLanguage` for the order. */
export function pickMessages<T>(
  dictionaries: Readonly<Record<string, T>> & { en: T },
  locale: string,
): T {
  return dictionaries[
    messageLanguage(locale, Object.keys(dictionaries))
  ] as T;
}
