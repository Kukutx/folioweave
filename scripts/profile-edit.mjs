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

/** Puts `contents` where `expected` (null: no file) stands, through a staged
 * file, so a reader sees the old file or the new one, never half of either.
 * When the file holds anything else, an author saved it meanwhile: nothing is
 * written and the answer is false. That is read before staging, so a rollback
 * with nothing to put back needs no room on the disk, and again right before
 * the file is replaced. */
async function replaceFile(filename, expected, contents, staged) {
  const unchanged = async () => (await readOptional(filename)) === expected;
  if (!(await unchanged())) return false;
  if (contents === expected) return true;
  await fs.mkdir(path.dirname(filename), { recursive: true });
  await fs.writeFile(staged, contents);
  if (!(await unchanged())) return false;
  await fs.rename(staged, filename);
  return true;
}

const PROFILE_CHANGED =
  "The profile changed while configuring it. Retry with the current file.";

/**
 * Validate first; failed publication restores exactly the prior author
 * config. `translate(sources, profile)` may return new contents for some
 * translation files (by file name), checked and written with the profile,
 * for a change such as a migration that moves translated wording too, or for a
 * new translation. A file that changed since `sources` was read stays as it
 * is, in the write and in the rollback.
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
      throw new Error(PROFILE_CHANGED);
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
      throw new Error(PROFILE_CHANGED);
    // An unchanged profile, as when a translation is saved, keeps the file as
    // its author formatted it.
    const next =
      JSON.stringify(candidate) === JSON.stringify(JSON.parse(previous))
        ? previous
        : JSON.stringify(candidate, null, 2) + "\n";
    const translationFile = (name) =>
      path.join(root, TRANSLATIONS_DIRECTORY, name);
    const journal = path.join(root, ".generated/profile-update.json");
    const staged = path.join(root, ".generated/profile-next.json");
    await fs
      .writeFile(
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
      )
      .catch(async (error) => {
        // Half a journal of a full disk has nothing to recover.
        if (error.code !== "EEXIST") await fs.rm(journal, { force: true });
        throw error;
      });
    const files = [
      { target: filename, before: previous, after: next },
      ...Object.entries(rewritten).map(([name, after]) => ({
        target: translationFile(name),
        before: sources[name] ?? null,
        after,
      })),
    ];
    const written = [];
    try {
      for (const file of files) {
        const { target, before, after } = file;
        if (!(await replaceFile(target, before, after, staged)))
          throw new Error(
            target === filename
              ? PROFILE_CHANGED
              : `${TRANSLATIONS_DIRECTORY}/${path.basename(target)} changed while configuring the profile. Retry with the current file.`,
          );
        if (before !== after) written.push(file);
      }
      await publishContent(prepared, root, {
        ...publicationOptions,
        lease,
        profileSource: next,
      });
    } catch (error) {
      // An author's concurrent edit stays: only what was written goes back.
      for (const { target, before, after } of written)
        if (before !== null) await replaceFile(target, after, before, staged);
        else if ((await readOptional(target)) === after)
          await fs.rm(target, { force: true });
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
