import fs from "node:fs/promises";
import path from "node:path";
import { canonicalLocale, siteLanguages } from "../src/i18n/locales.mjs";
import {
  applyTranslation,
  createSchemaLookup,
} from "../src/i18n/translations.mjs";
import { loadMarkdownBlogPosts } from "../src/blog/content-core.mjs";

/** Where translation files live, one `<locale>.json` per additional language. */
export const TRANSLATIONS_DIRECTORY = "content/translations";

/** Raw translation files by locale file name; README and other files are ignored. */
export async function readTranslationSources(root) {
  const directory = path.join(root, TRANSLATIONS_DIRECTORY);
  const entries = await fs
    .readdir(directory, { withFileTypes: true })
    .catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
  const sources = {};
  for (const entry of entries)
    if (entry.isFile() && entry.name.endsWith(".json"))
      sources[entry.name] = await fs.readFile(
        path.join(directory, entry.name),
        "utf8",
      );
  return sources;
}

/** Where posts live: the default language's directly, another's in `<locale>/`. */
export const BLOGS_DIRECTORY = "content/blogs";

/**
 * Each additional language's posts, from `content/blogs/<locale>/*.md`, held
 * to the same rules as the default language's. A file translates the
 * default-language post with the same name, or stands alone in its language.
 * A folder must be named after a language that `site.languages` lists; a
 * draft language's posts are checked like the others. Returns, by locale,
 * the language and all its posts (drafts included).
 */
export async function loadLanguagePosts({ root, languages, reservedSlugs }) {
  const directory = path.join(root, BLOGS_DIRECTORY);
  const entries = await fs
    .readdir(directory, { withFileTypes: true })
    .catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
  const all = [...languages.languages, ...languages.drafts];
  const errors = [];
  const byLocale = {};
  for (const entry of entries) {
    if (!entry.isDirectory() || /^[_.]/.test(entry.name)) continue;
    const where = `${BLOGS_DIRECTORY}/${entry.name}/`;
    let locale;
    try {
      locale = canonicalLocale(entry.name);
    } catch {
      errors.push(`${where} is not named after a language tag such as it-IT.`);
      continue;
    }
    const language = all.find((item) => item.locale === locale);
    if (!language || language.default) {
      errors.push(
        language
          ? `${where} holds posts in the default language; they go directly in ${BLOGS_DIRECTORY}/.`
          : `${where} holds posts in ${locale}, which site.languages does not list.`,
      );
      continue;
    }
    if (entry.name !== locale) {
      errors.push(`${where} must be named ${locale}.`);
      continue;
    }
    try {
      byLocale[locale] = {
        language,
        posts: loadMarkdownBlogPosts({
          blogsDir: path.join(directory, entry.name),
          reservedSlugs,
          hrefPrefix: `/${language.path}`,
        }).posts,
      };
    } catch (error) {
      for (const issue of error.issues ?? [error.message])
        errors.push(`${where}${issue}`);
    }
  }
  if (errors.length)
    throw new Error(
      `Posts in additional languages are not ready to publish:\n- ${errors.join("\n- ")}`,
    );
  return byLocale;
}

/**
 * How far a language's posts cover the default language's, by file name:
 * the posts it translates, the ones it does not yet, and its own.
 * @param {string[]} defaultSlugs @param {string[]} ownSlugs
 */
export function postCoverage(defaultSlugs, ownSlugs) {
  const own = new Set(ownSlugs);
  const base = new Set(defaultSlugs);
  return {
    translated: defaultSlugs.filter((slug) => own.has(slug)),
    untranslated: defaultSlugs.filter((slug) => !own.has(slug)),
    only: ownSlugs.filter((slug) => !base.has(slug)),
  };
}

const MAX_LISTED = 12;
const listed = (items) =>
  `${items.slice(0, MAX_LISTED).join(", ")}${items.length > MAX_LISTED ? ` and ${items.length - MAX_LISTED} more` : ""}`;

/**
 * Resolves the site's languages and builds one translated profile for each
 * additional language from its translation file. `check(profile, locale)`
 * runs the same publication checks as the default profile. Throws, with every
 * problem listed, when a file does not fit the profile, a published language
 * misses text or a path collides with an address the site already uses.
 * Draft languages are checked too, but missing text is only a warning.
 * With `strict: false` the problems are returned in `errors` instead.
 */
export function prepareLanguages({
  config,
  sources,
  schema,
  catalog,
  validate,
  check,
  takenPaths = [],
  strict = true,
}) {
  const resolved = siteLanguages(config);
  const all = [...resolved.languages, ...resolved.drafts];
  const errors = [];
  const warnings = [];
  for (const language of all)
    if (!language.default && takenPaths.includes(language.path))
      errors.push(
        `${language.locale}: /${language.path} is already an address of this site. Give the language another "path" in site.languages.`,
      );
  const byFile = new Map();
  for (const name of Object.keys(sources)) {
    const stem = name.slice(0, -".json".length);
    let locale;
    try {
      locale = canonicalLocale(stem);
    } catch {
      errors.push(
        `${TRANSLATIONS_DIRECTORY}/${name} is not named after a language tag such as it-IT.json.`,
      );
      continue;
    }
    const language = all.find((entry) => entry.locale === locale);
    if (!language || language.default) {
      errors.push(
        `${TRANSLATIONS_DIRECTORY}/${name} translates ${locale}, which ${language ? "is the default language (site.identity.locale)" : "site.languages does not list"}.`,
      );
      continue;
    }
    if (stem !== locale)
      errors.push(
        `${TRANSLATIONS_DIRECTORY}/${name} must be named ${locale}.json.`,
      );
    byFile.set(locale, name);
  }

  const lookup = createSchemaLookup({ schema, catalog });
  const translations = {};
  const report = [];
  for (const language of all) {
    if (language.default) continue;
    const file = byFile.get(language.locale);
    const where = `${TRANSLATIONS_DIRECTORY}/${language.locale}.json`;
    if (!file) {
      (language.draft ? warnings : errors).push(
        `${language.locale} has no translation file. Create ${where} (npm run folio -- language add ${language.locale} writes a starting one).`,
      );
      continue;
    }
    let translation;
    try {
      translation = JSON.parse(sources[file]);
    } catch (error) {
      errors.push(`${where} is not valid JSON: ${error.message}`);
      continue;
    }
    const result = applyTranslation(config, translation, lookup);
    for (const message of result.errors) errors.push(`${where}: ${message}`);
    for (const message of result.warnings)
      warnings.push(`${where}: ${message}`);
    if (result.missing.length)
      (language.draft ? warnings : errors).push(
        `${where} does not translate ${result.missing.length} text${result.missing.length === 1 ? "" : "s"}: ${listed(result.missing)}.${language.draft ? "" : ` Translate ${result.missing.length === 1 ? "it" : "them"}, or mark ${language.locale} "draft": true in site.languages until the translation is complete.`}`,
      );
    report.push({
      locale: language.locale,
      draft: language.draft,
      total: result.total,
      translated: result.translated,
      missing: result.missing,
      unchanged: result.unchanged,
    });
    if (result.errors.length) continue;
    const localized = result.profile;
    if (!validate(localized)) {
      errors.push(
        `${where} makes the profile invalid: ${JSON.stringify(validate.errors)}`,
      );
      continue;
    }
    try {
      check(localized, language.locale);
    } catch (error) {
      errors.push(`${where}: ${error.message}`);
      continue;
    }
    if (!language.draft) translations[language.locale] = localized;
  }
  if (errors.length && strict)
    throw new Error(
      `Languages are not ready to publish:\n- ${errors.join("\n- ")}${warnings.length ? `\nAlso note:\n- ${warnings.join("\n- ")}` : ""}`,
    );
  return { ...resolved, translations, report, warnings, errors };
}

/** One line per language for build output: coverage and what is left. */
export function describeLanguages(prepared) {
  const parts = [`${prepared.defaultLocale} (default)`];
  for (const entry of prepared.report) {
    const share = entry.total
      ? Math.floor((entry.translated / entry.total) * 100)
      : 100;
    parts.push(
      `${entry.locale}${entry.draft ? " draft" : ""} ${share}%${entry.missing.length ? `, ${entry.missing.length} missing` : ""}${entry.unchanged.length ? `, ${entry.unchanged.length} worded as in ${prepared.defaultLocale}` : ""}`,
    );
  }
  return parts.join("; ");
}
