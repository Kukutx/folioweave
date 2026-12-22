// Which of the framework's own files in public/ a site publishes.
//
// Next copies public/ whole into what every host serves (the static export's
// out/, the Cloudflare Worker's assets, Vercel's static files), so without
// this step every site would also serve the example profile's files and every
// template's fonts, pictures and credits. A site publishes:
// - the default browser icons, always;
// - a template's files, public/templates/<name>/, only with that template:
//   <name> is the template's id, or the first part of the ids of templates
//   that share their files (public/templates/refract/ for refract-light and
//   refract-dark);
// - the pictures of a template's sample content (public/templates/<id>/sample/)
//   and the example profile's files only while the site's published content
//   uses them: the media list of the last content build.
// The framework's files outside public/templates/ are the ones
// qa/assets-manifest.json lists; any other file in public/ is the site's own
// and always stays.
//
//   node scripts/public-files.mjs   (npm run build runs it after content:build)
//
// It changes public/ itself only in a Vercel build on a CI machine (Vercel's
// own builds set CI), whose checkout is thrown away afterwards; `vercel build`
// on someone's own computer leaves public/ alone. `npm run deploy` removes the
// same files from the Firebase export and the Cloudflare assets after
// building (scripts/deploy.mjs).
import fs from "node:fs";
import path from "node:path";
import { isEntry } from "./entry.mjs";

const root = path.resolve(import.meta.dirname, "..");

/** The framework's own files in public/, outside public/templates/. */
const INVENTORY = new Set(
  JSON.parse(
    fs.readFileSync(path.join(root, "qa/assets-manifest.json"), "utf8"),
  ).assets.map((asset) => asset.publicPath),
);

/** Browsers ask for these whatever the profile names. */
const ICONS = new Set([
  "favicon.ico",
  "favicon-16x16.png",
  "favicon-32x32.png",
  "apple-touch-icon.png",
]);

/** Classic's files from before templates had public/templates/. */
const CLASSIC_FILES = new Set([
  "assets/bird-cells-new.svg",
  "fonts/caveat-latin-400.woff2",
  "fonts/Caveat-OFL.txt",
]);

const TEMPLATE_FILE = /^templates\/([^/]+)\/(sample\/)?/;

/**
 * What a file in public/ is, by its path there (with `/`): `"icon"`,
 * `"example"` (the example profile's files and the pictures of a template's
 * sample), `{ template: name }` for a template's own file, or null for a
 * file the framework does not ship.
 */
export function frameworkFile(relative) {
  const owned = TEMPLATE_FILE.exec(relative);
  if (owned) return owned[2] ? "example" : { template: owned[1] };
  if (!INVENTORY.has(relative)) return null;
  if (ICONS.has(relative)) return "icon";
  if (CLASSIC_FILES.has(relative)) return { template: "classic" };
  return "example";
}

/** Whether template `id` serves the files of public/templates/`name`/. */
export function servesFolder(id, name) {
  return id === name || id.startsWith(`${name}-`);
}

/**
 * Whether a site publishes the file at `relative` in public/: `template` is
 * its template's id, `media` the paths (from `/`) its content publishes.
 */
export function publishes(relative, { template, media }) {
  const kind = frameworkFile(relative);
  if (kind === null || kind === "icon") return true;
  if (kind === "example") return media.has(`/${relative}`);
  return servesFolder(template, kind.template);
}

function filesIn(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs
    .readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(directory, path.join(entry.parentPath, entry.name))
        .replaceAll("\\", "/"),
    );
}

/**
 * Removes from `target` (a copy of public/ in a build's output, or public/
 * itself in a host's own checkout) each file of `publicDirectory` that the
 * site does not publish, and the folders that leaves empty. Files that are
 * not in public/, such as the pages of a static export, are never touched.
 * Returns the removed paths, sorted.
 */
export function removeUnusedPublicFiles(
  target,
  publication,
  publicDirectory = path.join(root, "public"),
) {
  const removed = [];
  for (const relative of filesIn(publicDirectory).sort()) {
    if (publishes(relative, publication)) continue;
    const file = path.join(target, relative);
    if (!fs.existsSync(file)) continue;
    fs.rmSync(file);
    removed.push(relative);
  }
  for (const relative of removed) {
    let folder = path.dirname(relative);
    while (folder !== ".") {
      const absolute = path.join(target, folder);
      if (!fs.existsSync(absolute) || fs.readdirSync(absolute).length) break;
      fs.rmdirSync(absolute);
      folder = path.dirname(folder);
    }
  }
  return removed;
}

/** The template and the published media of the last content build. */
export function lastPublication(projectRoot = root) {
  const { template, media } = JSON.parse(
    fs.readFileSync(
      path.join(projectRoot, ".generated/publication.json"),
      "utf8",
    ),
  );
  return { template, media: new Set(Object.keys(media)) };
}

/** Whether this build may change public/ itself: a Vercel build on a CI
 * machine, such as Vercel's own, whose checkout is not someone's working
 * copy. `vercel build` sets VERCEL on any computer. */
export function changesPublicInPlace(env = process.env) {
  return env.VERCEL === "1" && Boolean(env.CI) && env.CI !== "false";
}

if (isEntry(import.meta) && changesPublicInPlace()) {
  const removed = removeUnusedPublicFiles(
    path.join(root, "public"),
    lastPublication(),
  );
  console.log(
    `public/: ${removed.length} framework file${removed.length === 1 ? "" : "s"} this site does not publish left out of the build.`,
  );
}
