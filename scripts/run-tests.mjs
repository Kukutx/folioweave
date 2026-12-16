// Runs the node:test suites a list file names: one path per line, `#` for
// comments. The list must be in alphabetical order without repeats, so
// branches that each add a suite change different lines and merge cleanly.
// Arguments after the list file go to `node --test` (for example
// `--test-name-pattern=studio`).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isEntry } from "./entry.mjs";

const root = path.resolve(import.meta.dirname, "..");

/** The suites in a list file, or the problems that keep it from running. */
export function readTestList(file, cwd = root) {
  const entries = fs
    .readFileSync(path.resolve(cwd, file), "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  const problems = [];
  entries.forEach((entry, index) => {
    if (!fs.existsSync(path.resolve(cwd, entry)))
      problems.push(`${entry} does not exist`);
    const previous = entries[index - 1];
    if (previous === entry) problems.push(`${entry} is listed twice`);
    else if (previous !== undefined && previous > entry)
      problems.push(`${entry} comes before ${previous} alphabetically`);
  });
  if (entries.length === 0) problems.push(`${file} lists no suites`);
  return { entries, problems };
}

if (isEntry(import.meta)) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) {
    console.error(
      "Usage: node scripts/run-tests.mjs <list file> [node --test options]",
    );
    process.exit(2);
  }
  const { entries, problems } = readTestList(file);
  if (problems.length) {
    console.error(`${file}:\n${problems.map((p) => `  ${p}`).join("\n")}`);
    process.exit(1);
  }
  const result = spawnSync(process.execPath, ["--test", ...rest, ...entries], {
    cwd: root,
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}
