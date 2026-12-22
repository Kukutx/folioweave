// What Studio's content editor edits, and how each part is saved. A part is
// one of:
//
//   block        a top-level block of site.json, including the blocks that
//                templates bring (a shop, an interlude); a block the current
//                template needs but the profile lacks is offered with a
//                starting value
//   settings     the current template's settings (template.settings.<id>)
//   options      an enabled plugin's options (plugins.<id>.options)
//   translation  a language's translation file (content/translations/)
//
// Every save goes through the same validation and publication as a build,
// under the project's write lock, and writes nothing when it fails. The
// version is a digest of site.json and the translation files, so a save made
// from a page that loaded an older state is refused.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { loadCatalog } from "../src/core/extensions.mjs";
import { PROFILE_FILE } from "../src/core/profile-files.mjs";
import { canonicalLocale } from "../src/i18n/locales.mjs";
import { languageStatus } from "./language-cli.mjs";
import { readTranslationSources, TRANSLATIONS_DIRECTORY } from "./languages.mjs";
import {
  editableBlocks,
  readableError,
  replaceBlock,
  updateProfile,
} from "./profile-edit.mjs";
import { readOptional, withProjectWriteLock } from "./project-lock.mjs";
import { readTemplateSample } from "./template-sample.mjs";

export const PART_KINDS = Object.freeze([
  "block",
  "settings",
  "options",
  "translation",
]);

async function snapshot(root) {
  const [source, translations] = await Promise.all([
    fs.readFile(path.join(root, PROFILE_FILE), "utf8"),
    readTranslationSources(root),
  ]);
  const hash = createHash("sha256").update(source);
  for (const name of Object.keys(translations).sort())
    hash.update(`\0${name}\0${translations[name]}`);
  return {
    source,
    profile: JSON.parse(source),
    translations,
    version: hash.digest("hex"),
  };
}

/** Descriptions from the composed schema, for the editor's hint line. */
async function blockDescriptions(root) {
  const schema = JSON.parse(
    await fs.readFile(path.join(root, "site.schema.json"), "utf8"),
  );
  return Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([key, value]) => [
      key,
      value.description ?? null,
    ]),
  );
}

/** The editable parts of the project with the version they were read at. */
export async function contentParts(root) {
  const { profile, translations, version } = await snapshot(root);
  const catalog = loadCatalog(root);
  const descriptions = await blockDescriptions(root);
  const templateId = profile.template?.id ?? "classic";
  const template = catalog.templates.find((item) => item.id === templateId);
  const sample = readTemplateSample(root, templateId);
  const parts = editableBlocks(profile).map((key) => ({
    kind: "block",
    key,
    value: profile[key],
    description: descriptions[key] ?? null,
  }));
  // Blocks the template brings or needs that the profile does not have yet.
  const offered = new Set([
    ...(template?.requires ?? []).filter((key) => !key.includes(".")),
    ...catalog.blocks
      .filter((block) => block.owner === templateId)
      .map((block) => block.key),
  ]);
  for (const key of offered) {
    if (profile[key] !== undefined) continue;
    const block = catalog.blocks.find((item) => item.key === key);
    if (!block) continue;
    parts.push({
      kind: "block",
      key,
      value: structuredClone(sample?.[key] ?? block.empty ?? {}),
      description: block.schema?.description ?? null,
      missing: true,
      required: (template?.requires ?? []).includes(key),
    });
  }
  if (template?.optionsSchema)
    parts.push({
      kind: "settings",
      key: templateId,
      name: template.name,
      value: profile.template?.settings?.[templateId] ?? {},
      description: template.optionsSchema.description ?? template.description,
    });
  for (const plugin of catalog.plugins)
    if (profile.plugins?.[plugin.id]?.enabled && plugin.optionsSchema)
      parts.push({
        kind: "options",
        key: plugin.id,
        name: plugin.name,
        value: profile.plugins[plugin.id].options ?? {},
        description: plugin.setupHelp ?? plugin.description,
      });
  const status = await languageStatus(root);
  for (const language of status.languages) {
    if (language.default) continue;
    const file = `${language.locale}.json`;
    let value = null;
    try {
      value = translations[file] === undefined ? {} : JSON.parse(translations[file]);
    } catch {
      // Shown as text so the author can repair it.
      value = translations[file];
    }
    parts.push({
      kind: "translation",
      key: language.locale,
      name: language.label,
      value,
      draft: Boolean(language.draft),
      total: language.total,
      missing: language.missing,
      unchanged: language.unchanged,
    });
  }
  return {
    version,
    defaultLocale: status.defaultLocale,
    parts,
    problems: [...status.errors, ...status.warnings],
  };
}

function profileEdit(kind, key, value) {
  return (candidate) => {
    if (kind === "block") return replaceBlock(candidate, key, value);
    if (value === null || typeof value !== "object" || Array.isArray(value))
      throw new Error(`${kind === "settings" ? "Settings" : "Options"} are a JSON object.`);
    if (kind === "settings") {
      if ((candidate.template?.id ?? "classic") !== key)
        throw new Error(`${key} is not the current template.`);
      candidate.template = {
        ...candidate.template,
        id: key,
        settings: { ...candidate.template?.settings, [key]: value },
      };
    } else {
      if (!candidate.plugins?.[key]?.enabled)
        throw new Error(`The ${key} plugin is not enabled.`);
      candidate.plugins[key] = { ...candidate.plugins[key], options: value };
    }
    return candidate;
  };
}

/**
 * Writes a translation file, then publishes as a build would; a failure puts
 * the previous file back. The profile itself is unchanged.
 */
async function saveTranslation(root, locale, value, expectedSource) {
  const canonical = canonicalLocale(locale);
  if (canonical !== locale) throw new Error(`Not a language tag: ${locale}`);
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("A translation is a JSON object.");
  const file = path.join(root, TRANSLATIONS_DIRECTORY, `${locale}.json`);
  await withProjectWriteLock(root, async (lease) => {
    const previous = await readOptional(file);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
    try {
      await updateProfile(root, (candidate) => candidate, {
        lease,
        expectedSource,
      });
    } catch (error) {
      if (previous === null) await fs.rm(file, { force: true });
      else await fs.writeFile(file, previous);
      throw error;
    }
  });
}

/** Saves one part if the project is still at `version`. */
export async function saveContentPart(root, kind, key, { value, version }) {
  if (!PART_KINDS.includes(kind)) throw new Error(`Not a part: ${kind}`);
  const current = await snapshot(root);
  if (version !== current.version)
    throw new Error(
      "The site's files changed since this page loaded them. Reload to edit the current files.",
    );
  if (kind === "translation") {
    const listed = (current.profile.site?.languages ?? []).some(
      (entry) => canonicalLocale(entry.locale) === key,
    );
    if (!listed) throw new Error(`${key} is not one of the site's languages.`);
  }
  try {
    if (kind === "translation")
      await saveTranslation(root, key, value, current.source);
    else
      await updateProfile(root, profileEdit(kind, key, value), {
        expectedSource: current.source,
      });
  } catch (error) {
    throw new Error(readableError(error.message));
  }
}
