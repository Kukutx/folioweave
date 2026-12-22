import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { qaTempRoot } from "./temp-directory.mjs";
import {
  NOTES_DIRECTORY,
  localDate,
  pendingNotes,
  readNotes,
  release,
  releaseNotes,
} from "../scripts/changelog.mjs";

const root = path.resolve(import.meta.dirname, "..");

function project(t, changelog, notes = {}) {
  const directory = fs.mkdtempSync(path.join(qaTempRoot, "changelog-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.writeFileSync(path.join(directory, "CHANGELOG.md"), changelog);
  fs.mkdirSync(path.join(directory, NOTES_DIRECTORY));
  fs.writeFileSync(
    path.join(directory, NOTES_DIRECTORY, "README.md"),
    "# Notes\n",
  );
  for (const [name, text] of Object.entries(notes))
    fs.writeFileSync(path.join(directory, NOTES_DIRECTORY, name), text);
  return directory;
}

const CHANGELOG = `# Changelog

Intro.

## Unreleased

- Old entry written in place.

## 1.0.0 — 2026-01-01

- First release.
`;

test("the notes waiting in changelog.d/ are well formed", () => {
  const { problems } = readNotes(root);
  assert.deepEqual(problems, []);
});

test("a release writes Unreleased entries and the notes, in name order, and removes the notes", (t) => {
  const directory = project(t, CHANGELOG, {
    "b-second.md": "- Second note,\n  wrapped.\n",
    "a-first.md": "- First note.\n",
  });
  assert.equal(
    pendingNotes(directory).text,
    "- Old entry written in place.\n- First note.\n- Second note,\n  wrapped.",
  );
  const done = release(directory, "1.0.1", "2026-12-11");
  assert.deepEqual(done.files, ["a-first.md", "b-second.md"]);
  assert.equal(
    fs.readFileSync(path.join(directory, "CHANGELOG.md"), "utf8"),
    `# Changelog

Intro.

## Unreleased

## 1.0.1 — 2026-12-11

- Old entry written in place.
- First note.
- Second note,
  wrapped.

## 1.0.0 — 2026-01-01

- First release.
`,
  );
  assert.deepEqual(fs.readdirSync(path.join(directory, NOTES_DIRECTORY)), [
    "README.md",
  ]);
  assert.throws(
    () => release(directory, "1.0.2", "2026-12-12"),
    /Nothing to release/,
  );
});

test("a release is refused for a malformed note, a repeated version or a bad date", (t) => {
  const directory = project(t, CHANGELOG, { "prose.md": "Just a sentence.\n" });
  assert.match(readNotes(directory).problems.join(), /must hold list entries/);
  assert.throws(
    () => release(directory, "1.0.1", "2026-12-11"),
    /list entries/,
  );
  fs.rmSync(path.join(directory, NOTES_DIRECTORY, "prose.md"));
  fs.writeFileSync(
    path.join(directory, NOTES_DIRECTORY, "note.md"),
    "- Fine.\n",
  );
  assert.throws(() => release(directory, "1.0.0", "2026-12-11"), /already has/);
  assert.throws(
    () => release(directory, "v1.0.1", "2026-12-11"),
    /not a version/,
  );
  assert.throws(() => release(directory, "1.0.1", "11/12/2026"), /not a date/);
  fs.writeFileSync(path.join(directory, NOTES_DIRECTORY, "empty.md"), "\n");
  assert.match(readNotes(directory).problems.join(), /empty\.md is empty/);
});

test("a note holds only list entries, under a .md name", (t) => {
  const directory = project(t, CHANGELOG, {
    "heading.md": "- Fine first line.\n\n## Not a section\n",
    "paragraph.md": "- Entry.\nA line that is not wrapped.\n",
    "crlf.md": "- Written on Windows,\r\n\r\n  wrapped.\r\n",
    ".DS_Store": "",
    "other.markdown": "- Never released.\n",
  });
  const problems = readNotes(directory).problems.join("\n");
  assert.match(problems, /heading\.md must hold list entries/);
  assert.match(problems, /paragraph\.md must hold list entries/);
  assert.doesNotMatch(problems, /crlf\.md|DS_Store/);
  assert.match(problems, /other\.markdown must be a \.md file/);
  assert.throws(() => release(directory, "1.0.1", "2026-12-11"), /\.md file/);
});

test("a version's own heading blocks it, not a pre-release or another spacing", (t) => {
  const directory = project(
    t,
    CHANGELOG.replace("## 1.0.0 —", "##  1.0.0 —").replace(
      "## Unreleased\n",
      "## Unreleased\n\n## 1.0.1-rc.1 — 2026-12-01\n",
    ),
    { "note.md": "- Fine.\n" },
  );
  assert.throws(() => release(directory, "1.0.0", "2026-12-11"), /already has/);
  assert.doesNotThrow(() => release(directory, "1.0.1", "2026-12-11"));
});

test("a version's notes for GitHub link to its files at its tag", (t) => {
  const directory = project(
    t,
    `# Changelog

See [upgrading](docs/UPGRADING.md).

## Unreleased

## 1.1.0 — 2026-02-01

- One ([docs/SITES.md](docs/SITES.md)), wrapped
  ([PLUGINS.md](docs/PLUGINS.md#business-plugins)).
- [Kept](https://example.com/a), [kept](#here), [root](./README.md).

## 1.0.0 — 2026-01-01

- First ([docs](docs/OLD.md)).
`,
  );
  fs.writeFileSync(
    path.join(directory, "package.json"),
    JSON.stringify({
      repository: { url: "git+https://github.com/Kukutx/folioweave.git" },
    }),
  );
  const files = "https://github.com/Kukutx/folioweave/blob";
  assert.equal(
    releaseNotes(directory, "1.1.0"),
    `- One ([docs/SITES.md](${files}/v1.1.0/docs/SITES.md)), wrapped
  ([PLUGINS.md](${files}/v1.1.0/docs/PLUGINS.md#business-plugins)).
- [Kept](https://example.com/a), [kept](#here), [root](${files}/v1.1.0/README.md).`,
  );
  assert.equal(
    releaseNotes(directory, "1.0.0"),
    `- First ([docs](${files}/v1.0.0/docs/OLD.md)).`,
  );
  assert.throws(() => releaseNotes(directory, "1.1"), /no section for "1\.1"/);
});

test("the default release date is the local calendar day", (t) => {
  // Ahead of UTC, so half past midnight is still the day before in UTC.
  const zone = process.env.TZ;
  process.env.TZ = "Europe/Rome";
  t.after(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  assert.equal(localDate(new Date(2026, 0, 2, 0, 30)), "2026-01-02");
});
