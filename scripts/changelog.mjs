// Release notes wait in changelog.d/, one Markdown file per change, so
// branches never edit the same lines of CHANGELOG.md (changelog.d/README.md).
//
//   npm run changelog                      what the next release will say
//   npm run changelog -- check             refuses a malformed note
//   npm run changelog -- release <x.y.z> [--date YYYY-MM-DD]
//                                          writes those notes as that version's
//                                          section of CHANGELOG.md (dated today
//                                          in local time unless --date) and
//                                          removes the files
//   npm run --silent changelog -- notes <x.y.z>
//                                          that version's section, for the
//                                          GitHub release
//
// Entries still written under "## Unreleased" in CHANGELOG.md come first, then
// the files in changelog.d/ in the order of their names.
import fs from "node:fs";
import path from "node:path";
import { isEntry } from "./entry.mjs";

const root = path.resolve(import.meta.dirname, "..");
export const NOTES_DIRECTORY = "changelog.d";
const UNRELEASED = "## Unreleased";

/** The note files waiting in changelog.d/, by name, and what is wrong with them. */
export function readNotes(project = root) {
  const directory = path.join(project, NOTES_DIRECTORY);
  const files = fs.existsSync(directory)
    ? fs
        .readdirSync(directory)
        // Hidden files are the system's or an editor's (.DS_Store, swap files).
        .filter((name) => name !== "README.md" && !name.startsWith("."))
        .sort()
    : [];
  const problems = [];
  // A note under another name would never be released.
  for (const name of files.filter((name) => !name.endsWith(".md")))
    problems.push(`${NOTES_DIRECTORY}/${name} must be a .md file`);
  const notes = files
    .filter((name) => name.endsWith(".md"))
    .map((name) => {
      const text = fs
        .readFileSync(path.join(directory, name), "utf8")
        .replace(/\r\n/g, "\n")
        .trim();
      if (!text) problems.push(`${NOTES_DIRECTORY}/${name} is empty`);
      // Only list entries and their wrapped lines: anything else (a heading,
      // a paragraph) would land in CHANGELOG.md as it is.
      else if (!text.split("\n").every((line) => /^(?:- |  |\s*$)/.test(line)))
        problems.push(
          `${NOTES_DIRECTORY}/${name} must hold list entries that start with "- " and continue with two spaces`,
        );
      return { name, text };
    });
  return { notes, problems };
}

/** Today in this computer's time zone, as YYYY-MM-DD. */
export function localDate(now = new Date()) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Where the Unreleased section's entries start and end in CHANGELOG.md. */
function unreleasedSection(changelog) {
  const heading = changelog.indexOf(`\n${UNRELEASED}\n`);
  if (heading < 0) return null;
  const start = heading + UNRELEASED.length + 2;
  const next = changelog.indexOf("\n## ", start);
  return { start, end: next < 0 ? changelog.length : next + 1 };
}

/** The notes of the next release: Unreleased entries, then changelog.d/. */
export function pendingNotes(project = root) {
  const changelog = fs.readFileSync(path.join(project, "CHANGELOG.md"), "utf8");
  const section = unreleasedSection(changelog);
  const unreleased = section
    ? changelog.slice(section.start, section.end).trim()
    : "";
  const { notes, problems } = readNotes(project);
  const text = [unreleased, ...notes.map((note) => note.text)]
    .filter(Boolean)
    .join("\n");
  return { text, problems, files: notes.map((note) => note.name) };
}

/**
 * Writes the pending notes as `version`'s section, right below an emptied
 * Unreleased heading, and removes the note files.
 */
export function release(project, version, date) {
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw new Error(`"${version}" is not a version like 1.5.5.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error(`"${date}" is not a date like 2026-12-11.`);
  const file = path.join(project, "CHANGELOG.md");
  const changelog = fs.readFileSync(file, "utf8");
  if (
    new RegExp(`^##\\s+${version.replaceAll(".", "\\.")}(?:\\s|$)`, "m").test(
      changelog,
    )
  )
    throw new Error(`CHANGELOG.md already has a section for ${version}.`);
  const { text, problems, files } = pendingNotes(project);
  if (problems.length) throw new Error(problems.join("\n"));
  if (!text) throw new Error("Nothing to release: no notes are waiting.");
  const section = unreleasedSection(changelog);
  if (!section)
    throw new Error(
      `CHANGELOG.md has no "${UNRELEASED}" heading to release from.`,
    );
  const entry = `\n## ${version} — ${date}\n\n${text}\n\n`;
  fs.writeFileSync(
    file,
    changelog.slice(0, section.start) + entry + changelog.slice(section.end),
  );
  for (const name of files)
    fs.rmSync(path.join(project, NOTES_DIRECTORY, name));
  return { version, date, files };
}

/**
 * `version`'s section of CHANGELOG.md, as its GitHub release shows it: a
 * release page has no folder to resolve a relative link from, so those point
 * to the files at that version's tag.
 */
export function releaseNotes(project, version) {
  const changelog = fs
    .readFileSync(path.join(project, "CHANGELOG.md"), "utf8")
    .replace(/\r\n/g, "\n");
  const [, ...sections] = changelog.split(/^## /m);
  const section = sections.find((text) => text.split(/\s/, 1)[0] === version);
  if (!section)
    throw new Error(`CHANGELOG.md has no section for "${version}".`);
  const { repository } = JSON.parse(
    fs.readFileSync(path.join(project, "package.json"), "utf8"),
  );
  const files = `${repository.url.replace(/^git\+|\.git$/g, "")}/blob/v${version}/`;
  return section
    .slice(section.indexOf("\n"))
    .trim()
    .replace(
      /\]\((?!#|[a-z][a-z\d+.-]*:)([^)\s]+)\)/gi,
      (_, target) => `](${new URL(target, files)})`,
    );
}

if (isEntry(import.meta)) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (!command) {
      const { text, problems } = pendingNotes();
      if (problems.length) throw new Error(problems.join("\n"));
      console.log(text || "No notes are waiting for the next release.");
    } else if (command === "check") {
      const { problems, notes } = readNotes();
      if (problems.length) throw new Error(problems.join("\n"));
      console.log(
        `${notes.length} release note(s) in ${NOTES_DIRECTORY}/ are well formed.`,
      );
    } else if (command === "release") {
      const [version] = rest;
      const at = rest.indexOf("--date");
      const date = at >= 0 ? rest[at + 1] : localDate();
      const done = release(root, version ?? "", date ?? "");
      console.log(
        `CHANGELOG.md now has ${done.version} — ${done.date}; removed ${done.files.length} note(s) from ${NOTES_DIRECTORY}/. Set the version to match with \`npm version ${done.version} --no-git-tag-version\` (package.json and package-lock.json).`,
      );
    } else if (command === "notes") {
      console.log(releaseNotes(root, rest[0] ?? ""));
    } else {
      throw new Error(
        `Unknown command "${command}". Use check, release <version> or notes <version>.`,
      );
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
