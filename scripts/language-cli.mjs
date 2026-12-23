import fs from "node:fs/promises";
import path from "node:path";
import { canonicalLocale, siteLanguages } from "../src/i18n/locales.mjs";
import {
  createSchemaLookup,
  translationSkeleton,
} from "../src/i18n/translations.mjs";
import { updateProfile } from "./profile-edit.mjs";
import { createProjectContext } from "./project-context.mjs";
import {
  BLOGS_DIRECTORY,
  postCoverage,
  prepareLanguages,
  readTranslationSources,
  TRANSLATIONS_DIRECTORY,
} from "./languages.mjs";
import { loadMarkdownBlogPosts } from "../src/blog/content-core.mjs";
import { PROFILE_FILE } from "../src/core/profile-files.mjs";

async function readProfile(root) {
  return JSON.parse(await fs.readFile(path.join(root, PROFILE_FILE), "utf8"));
}

/** Names of the published posts in a folder; the build reports a folder
 * that does not load, so here it counts as none. */
function postNames(directory) {
  try {
    return loadMarkdownBlogPosts({ blogsDir: directory })
      .posts.filter((post) => !post.draft)
      .map((post) => post.slug);
  } catch {
    return [];
  }
}

/**
 * Every language of the site with its coverage: its texts, and which of the
 * default language's posts it translates. Unlike publication, this
 * reports a language whose translation is incomplete instead of failing.
 */
export async function languageStatus(root) {
  const [profile, sources, context] = await Promise.all([
    readProfile(root),
    readTranslationSources(root),
    createProjectContext(root),
  ]);
  // Report coverage as if every language were a draft, so one incomplete
  // translation does not hide the others.
  const asDrafts = structuredClone(profile);
  for (const entry of asDrafts.site.languages ?? []) entry.draft = true;
  const prepared = prepareLanguages({
    config: asDrafts,
    sources,
    schema: context.schema,
    catalog: context.catalog,
    validate: context.validate,
    check() {},
    strict: false,
  });
  const { languages, drafts } = siteLanguages(profile);
  const defaultPosts = postNames(path.join(root, BLOGS_DIRECTORY));
  return {
    defaultLocale: prepared.defaultLocale,
    languages: [...languages, ...drafts].map((entry) => {
      const report = prepared.report.find(
        (item) => item.locale === entry.locale,
      );
      return {
        locale: entry.locale,
        path: entry.path,
        label: entry.label,
        default: entry.default,
        draft: entry.draft,
        total: report?.total ?? 0,
        missing: report?.missing ?? [],
        unchanged: report?.unchanged ?? [],
        ...(entry.default
          ? {}
          : {
              posts: postCoverage(
                defaultPosts,
                postNames(path.join(root, BLOGS_DIRECTORY, entry.locale)),
              ),
            }),
      };
    }),
    warnings: prepared.warnings,
    errors: prepared.errors,
  };
}

/**
 * Adds a draft language: lists it in site.languages and writes, in the same
 * transaction, a starting translation file with the profile's current wording.
 * A file that exists already is left alone.
 */
export async function addLanguage(root, tag, { dryRun = false } = {}) {
  const locale = canonicalLocale(tag);
  const profile = await readProfile(root);
  const { defaultLocale, languages, drafts } = siteLanguages(profile);
  if (locale === defaultLocale)
    throw new Error(`${locale} is already the default language.`);
  if ([...languages, ...drafts].some((entry) => entry.locale === locale))
    throw new Error(`${locale} is already in site.languages.`);
  const { schema, catalog } = await createProjectContext(root);
  const lookup = createSchemaLookup({ schema, catalog });
  const name = `${locale}.json`;
  await updateProfile(
    root,
    (candidate) => {
      candidate.site.languages = [
        ...(candidate.site.languages ?? []),
        { locale, draft: true },
      ];
      return candidate;
    },
    {
      dryRun,
      translate: (sources, current) =>
        sources[name] === undefined
          ? {
              [name]: `${JSON.stringify(translationSkeleton(current, lookup), null, 2)}\n`,
            }
          : {},
    },
  );
  return { locale, file: `${TRANSLATIONS_DIRECTORY}/${name}` };
}

/** Publishes a draft language; publication refuses it while text is missing. */
export async function publishLanguage(root, tag, { dryRun = false } = {}) {
  const locale = canonicalLocale(tag);
  await updateProfile(
    root,
    (candidate) => {
      const entry = (candidate.site.languages ?? []).find(
        (item) => canonicalLocale(item.locale) === locale,
      );
      if (!entry) throw new Error(`${locale} is not in site.languages.`);
      if (!entry.draft) throw new Error(`${locale} is already published.`);
      delete entry.draft;
      return candidate;
    },
    { dryRun },
  );
  return locale;
}
