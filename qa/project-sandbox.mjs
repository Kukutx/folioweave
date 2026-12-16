// A copy of the project that a test may change: the files Git tracks (and
// new ones it does not ignore), the generated sources the build reads, and
// a link to the installed dependencies. It lives under .generated/, inside
// the project, so builds resolve the linked dependencies from there.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { qaTempRoot } from "./temp-directory.mjs";

const root = path.resolve(import.meta.dirname, "..");

/** Copies the project into a new directory and returns its path. */
export function copyProject(prefix = "project-") {
  const sandbox = fs.mkdtempSync(path.join(qaTempRoot, prefix));
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  for (const file of files) {
    const from = path.join(root, file);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(path.join(sandbox, file)), { recursive: true });
    fs.copyFileSync(from, path.join(sandbox, file));
  }
  for (const file of fs.readdirSync(path.join(root, "src/site")))
    if (!fs.existsSync(path.join(sandbox, "src/site", file)))
      fs.copyFileSync(
        path.join(root, "src/site", file),
        path.join(sandbox, "src/site", file),
      );
  fs.symlinkSync(
    path.join(root, "node_modules"),
    path.join(sandbox, "node_modules"),
    "junction",
  );
  return sandbox;
}

/** copyProject for a node:test test, removed when the test ends. */
export function projectSandbox(t, prefix = "project-") {
  const sandbox = copyProject(prefix);
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  return sandbox;
}
