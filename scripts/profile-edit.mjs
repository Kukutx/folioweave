import fs from "node:fs/promises";
import path from "node:path";
import {
  prepareContent,
  publishContent,
  assertProjectPublicationAllowed,
} from "./content-build.mjs";
import {
  readTranslationSources,
  TRANSLATIONS_DIRECTORY,
} from "./languages.mjs";
import {
  assertProjectLease,
  readOptional,
  withProjectWriteLock,
} from "./project-lock.mjs";
import { PROFILE_FILE } from "../src/core/profile-files.mjs";

/** Writes `contents` to `filename` through a staged file, so a reader sees
 * the old file or the new one, never half of either. */
async function replaceFile(filename, contents, staged) {
  await fs.writeFile(staged, contents);
  await fs.rename(staged, filename);
}

/**
 * Validate first; failed publication restores exactly the prior author
 * config. `translate(sources, profile)` may return new contents for some
 * translation files (by file name), checked and written with the profile,
 * for a change such as a migration that moves translated wording too. A file
 * that changed since `sources` was read is never overwritten, by the write
 * or by the rollback.
 */
export async function updateProfile(
  root,
  transform,
  { dryRun = false, expectedSource, publicationOptions, lease, translate } = {},
) {
  const update = async (lease) => {
    assertProjectLease(root, lease);
    const filename = path.join(root, PROFILE_FILE);
    const previous = await fs.readFile(filename, "utf8");
    if (expectedSource !== undefined && previous !== expectedSource)
      throw new Error(
        "The profile changed while configuring it. Retry with the current file.",
      );
    const candidate = await transform(JSON.parse(previous));
    const sources = translate ? await readTranslationSources(root) : {};
    const rewritten = translate ? translate(sources, JSON.parse(previous)) : {};
    const prepared = await prepareContent(
      root,
      candidate,
      Object.keys(rewritten).length
        ? { translations: { ...sources, ...rewritten } }
        : undefined,
    );
    assertProjectPublicationAllowed(prepared, root, publicationOptions);
    if (dryRun) return { candidate, prepared, translations: rewritten };
    if ((await fs.readFile(filename, "utf8")) !== previous)
      throw new Error(
        "The profile changed while configuring it. Retry with the current file.",
      );
    const next = JSON.stringify(candidate, null, 2) + "\n";
    const translationFile = (name) =>
      path.join(root, TRANSLATIONS_DIRECTORY, name);
    const journal = path.join(root, ".generated/profile-update.json");
    const staged = path.join(root, ".generated/profile-next.json");
    await fs.writeFile(
      journal,
      JSON.stringify(
        {
          previous,
          next,
          ...(Object.keys(rewritten).length
            ? {
                translations: Object.fromEntries(
                  Object.keys(rewritten).map((name) => [
                    `${TRANSLATIONS_DIRECTORY}/${name}`,
                    {
                      previous: sources[name] ?? null,
                      next: rewritten[name],
                    },
                  ]),
                ),
              }
            : {}),
        },
        null,
        2,
      ),
      { flag: "wx" },
    );
    const written = [];
    try {
      await fs.writeFile(staged, next);
      if ((await fs.readFile(filename, "utf8")) !== previous)
        throw new Error(
          "The profile changed while configuring it. Retry with the current file.",
        );
      await fs.rename(staged, filename);
      for (const [name, contents] of Object.entries(rewritten)) {
        if (
          (await readOptional(translationFile(name))) !==
          (sources[name] ?? null)
        )
          throw new Error(
            `${TRANSLATIONS_DIRECTORY}/${name} changed while configuring the profile. Retry with the current file.`,
          );
        await fs.mkdir(path.dirname(translationFile(name)), {
          recursive: true,
        });
        await replaceFile(translationFile(name), contents, staged);
        written.push(name);
      }
      await publishContent(prepared, root, {
        ...publicationOptions,
        lease,
        profileSource: next,
      });
    } catch (error) {
      // Never overwrite an author's concurrent edit during rollback.
      if ((await readOptional(filename)) === next)
        await replaceFile(filename, previous, staged);
      for (const name of written)
        if ((await readOptional(translationFile(name))) === rewritten[name])
          if (sources[name] === undefined) await fs.rm(translationFile(name));
          else await replaceFile(translationFile(name), sources[name], staged);
      await fs.rm(staged, { force: true });
      await fs.unlink(journal);
      throw error;
    }
    await fs.unlink(journal);
    return { candidate, prepared, translations: rewritten };
  };
  return lease ? update(lease) : withProjectWriteLock(root, update);
}

/** Top-level profile keys that Studio edits elsewhere or never edits. */
export const RESERVED_BLOCKS = ["$schema", "template", "plugins"];

/** The content blocks an author can edit on their own, in profile order. */
export function editableBlocks(profile) {
  return Object.keys(profile).filter((key) => !RESERVED_BLOCKS.includes(key));
}

/**
 * Replace (or, with `remove`, delete) one top-level block. Validation of the
 * result belongs to the content pipeline; this only guards the key itself.
 */
export function replaceBlock(profile, key, value, { remove = false } = {}) {
  if (typeof key !== "string" || !/^[A-Za-z][A-Za-z0-9]*$/.test(key))
    throw new Error(`Not a profile block: ${key}`);
  if (RESERVED_BLOCKS.includes(key))
    throw new Error(`${key} is changed through templates and plugins.`);
  const next = structuredClone(profile);
  if (remove) delete next[key];
  else {
    if (value === undefined) throw new Error(`No value for ${key}.`);
    next[key] = structuredClone(value);
  }
  return next;
}

/** Schema errors arrive as a JSON list; give the author one line per problem. */
export function readableError(message) {
  const list = message.match(/^Invalid site profile: (\[.*\])$/s)?.[1];
  if (!list) return message;
  try {
    return JSON.parse(list)
      .map((item) => {
        const where =
          item.instancePath.slice(1).replaceAll("/", " › ") || "profile";
        const extra = item.params?.additionalProperty
          ? ` (${item.params.additionalProperty})`
          : item.params?.allowedValues
            ? ` (${item.params.allowedValues.join(", ")})`
            : "";
        return `${where}: ${item.message}${extra}`;
      })
      .join("\n");
  } catch {
    return message;
  }
}
