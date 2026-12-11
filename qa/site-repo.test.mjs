import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { qaTempRoot } from "./temp-directory.mjs";
import { createSite, releaseTags, upgradeSite } from "../scripts/site-repo.mjs";

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function write(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

/** A framework repository with two releases and unreleased work on develop. */
function framework(t) {
  const sandbox = fs.mkdtempSync(path.join(qaTempRoot, "sites-"));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  const root = path.join(sandbox, "framework");
  fs.mkdirSync(root);
  git(root, "init", "--quiet", "--initial-branch", "main");
  git(root, "config", "user.email", "qa@example.com");
  git(root, "config", "user.name", "QA");
  write(
    root,
    "governance/branch-policy.json",
    JSON.stringify({
      coreBranches: ["main", "develop"],
      personalBranch: "personal",
    }),
  );
  write(root, "site.json", '{"name":"demo"}\n');
  write(root, "app.txt", "1\n");
  git(root, "add", ".");
  git(root, "commit", "--quiet", "-m", "one");
  git(root, "tag", "v1.9.0");
  write(root, "app.txt", "2\n");
  git(root, "commit", "--quiet", "-am", "two");
  git(root, "tag", "v1.10.0");
  git(root, "switch", "--quiet", "-c", "develop");
  write(root, "app.txt", "unreleased\n");
  git(root, "commit", "--quiet", "-am", "work");
  return { sandbox, root };
}

test("release tags sort by version, not by text", (t) => {
  const { root } = framework(t);
  assert.deepEqual(releaseTags(root), ["v1.10.0", "v1.9.0"]);
});

test("a new site starts from a release, with main for the framework and personal for the site", (t) => {
  const { sandbox, root } = framework(t);
  const site = path.join(sandbox, "client");
  assert.equal(createSite(root, site, { dryRun: true }).tag, "v1.10.0");
  assert.equal(fs.existsSync(site), false, "a dry run creates nothing");
  createSite(root, site, { tag: "v1.9.0" });
  assert.equal(git(site, "branch", "--show-current"), "personal");
  assert.deepEqual(
    git(site, "for-each-ref", "--format=%(refname:short)", "refs/heads").split(
      "\n",
    ),
    ["main", "personal"],
  );
  assert.equal(
    git(site, "rev-parse", "main"),
    git(root, "rev-parse", "v1.9.0^{}"),
  );
  assert.equal(fs.readFileSync(path.join(site, "app.txt"), "utf8"), "1\n");
  assert.equal(git(site, "remote"), "upstream");
  assert.equal(git(site, "remote", "get-url", "--push", "upstream"), "no-push");
  assert.throws(() => createSite(root, site), /not empty/);
  assert.throws(
    () => createSite(root, path.join(sandbox, "x"), { tag: "v9.9.9" }),
    /Unknown release tag/,
  );
});

test("a site upgrade moves main to the release and merges it into the site", (t) => {
  const { sandbox, root } = framework(t);
  const site = path.join(sandbox, "client");
  createSite(root, site, { tag: "v1.9.0" });
  git(site, "config", "user.email", "qa@example.com");
  git(site, "config", "user.name", "QA");
  // The site's own change, on its own branch.
  write(site, "site.json", '{"name":"client"}\n');
  git(site, "commit", "--quiet", "-am", "client profile");
  // Local upstream: fetching it needs no network.
  git(site, "remote", "set-url", "upstream", root);
  assert.equal(upgradeSite(site, { dryRun: true }).changed, false);
  const result = upgradeSite(site);
  assert.deepEqual(result, {
    from: "v1.9.0",
    tag: "v1.10.0",
    branch: "personal",
    changed: true,
  });
  assert.equal(
    git(site, "rev-parse", "main"),
    git(root, "rev-parse", "v1.10.0^{}"),
  );
  assert.equal(git(site, "branch", "--show-current"), "personal");
  assert.equal(fs.readFileSync(path.join(site, "app.txt"), "utf8"), "2\n");
  assert.equal(
    fs.readFileSync(path.join(site, "site.json"), "utf8"),
    '{"name":"client"}\n',
  );
  assert.equal(upgradeSite(site).changed, false, "already current");

  // main carries the framework only.
  git(site, "switch", "--quiet", "main");
  write(site, "app.txt", "edited in the site\n");
  git(site, "commit", "--quiet", "-am", "wrong branch");
  assert.throws(
    () => upgradeSite(site, { tag: "v1.10.0" }),
    /main has commits/,
  );
  write(site, "dirty.txt", "x");
  assert.throws(() => upgradeSite(site), /Commit or stash/);
});

test("site upgrade refuses a repository without an upstream", (t) => {
  const { root } = framework(t);
  assert.throws(() => upgradeSite(root), /no upstream remote/);
});
