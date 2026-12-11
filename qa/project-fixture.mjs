import fs from "node:fs/promises";
import path from "node:path";
import { updateProfile } from "../scripts/profile-edit.mjs";
import { publishContent } from "../scripts/content-build.mjs";
import { collectAssets } from "../src/site/content-policy.mjs";
import { qaTempRoot } from "./temp-directory.mjs";
import { DEMO_PROFILE, PROFILE_FILE } from "../src/core/profile-files.mjs";

function assertFixture(root) {
  if (path.dirname(path.resolve(root)) !== qaTempRoot)
    throw new Error("Not an owned QA fixture");
}
// CI variables describe the real checkout, never these disposable projects.
export function publishFixture(prepared, root, options) {
  assertFixture(root);
  return publishContent(prepared, root, {
    targetBranch: "snapshot",
    ...options,
  });
}
export function updateFixture(root, transform, options) {
  assertFixture(root);
  return updateProfile(root, transform, {
    ...options,
    publicationOptions: { targetBranch: "snapshot" },
  });
}

/** Seed target-owned definitions explicitly; tests must not borrow the caller's catalog. */
export async function seedProjectDefinitions(target) {
  const root = path.resolve(import.meta.dirname, "..");
  for (const relative of [
    "src/templates",
    "src/plugins",
    "src/blocks",
    "src/core/profile.schema.json",
    "src/site/routes.json",
    "governance",
  ]) {
    await fs.mkdir(path.dirname(path.join(target, relative)), {
      recursive: true,
    });
    await fs.cp(path.join(root, relative), path.join(target, relative), {
      recursive: true,
    });
  }
}

/** One template in a sandbox, with the shared content blocks templates may
 * require; copying the template directory alone leaves its requires dangling. */
export async function seedTemplate(target, id) {
  const root = path.resolve(import.meta.dirname, "..");
  for (const relative of [`src/templates/${id}`, "src/blocks"])
    await fs.cp(path.join(root, relative), path.join(target, relative), {
      recursive: true,
    });
}

/** A disposable project with the demo profile, without projects so that
 * only the demo's few pictures are copied, removed when the test ends.
 * `change(profile)` adjusts the profile before it is written. */
export async function demoProjectFixture(t, change = (profile) => profile) {
  const root = path.resolve(import.meta.dirname, "..");
  const target = await fs.mkdtemp(path.join(qaTempRoot, "platform-"));
  t.after(async () => {
    assertFixture(target);
    await fs.rm(target, { recursive: true, force: true });
  });
  await seedProjectDefinitions(target);
  await fs.copyFile(
    path.join(root, "site.schema.json"),
    path.join(target, "site.schema.json"),
  );
  const demo = JSON.parse(
    await fs.readFile(path.join(root, DEMO_PROFILE), "utf8"),
  );
  demo.features.work = false;
  demo.projects = [];
  const profile = change(demo);
  for (const asset of collectAssets(profile)) {
    const relative = path.join(
      asset.startsWith("/portfolio/") ? "content/assets" : "public",
      asset.slice(1),
    );
    await fs.mkdir(path.dirname(path.join(target, relative)), {
      recursive: true,
    });
    await fs.copyFile(path.join(root, relative), path.join(target, relative));
  }
  await fs.mkdir(path.join(target, "src/blog"), { recursive: true });
  await fs.writeFile(path.join(target, "src/blog/custom-posts.json"), "[]");
  await fs.mkdir(path.join(target, "content/blogs"), { recursive: true });
  await fs.writeFile(path.join(target, PROFILE_FILE), JSON.stringify(profile));
  return { target, profile };
}
