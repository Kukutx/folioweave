// What a site publishes of the framework's files in public/
// (scripts/public-files.mjs): the example profile's files only while its
// content uses them, a template's files only with that template.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { prepareContent } from "../scripts/content-build.mjs";
import {
  frameworkFile,
  publishes,
  removeUnusedPublicFiles,
} from "../scripts/public-files.mjs";
import {
  fillFromSample,
  readTemplateSample,
} from "../scripts/template-sample.mjs";
import { DEMO_PROFILE } from "../src/core/profile-files.mjs";
import { qaTempRoot } from "./temp-directory.mjs";

const root = path.resolve(import.meta.dirname, "..");
const publicDirectory = path.join(root, "public");
const demo = () =>
  JSON.parse(fs.readFileSync(path.join(root, DEMO_PROFILE), "utf8"));

const filesIn = (directory) =>
  fs
    .readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(directory, path.join(entry.parentPath, entry.name))
        .replaceAll("\\", "/"),
    )
    .sort();

/** Every file the framework ships in public/: the reviewed inventory and the
 * templates' own folders. */
const shipped = [
  ...JSON.parse(
    fs.readFileSync(path.join(root, "qa/assets-manifest.json"), "utf8"),
  ).assets.map((asset) => asset.publicPath),
  ...filesIn(path.join(publicDirectory, "templates")).map(
    (relative) => `templates/${relative}`,
  ),
].sort();

/** A build's output: a copy of every shipped file beside a site page and a
 * file of the site's own. */
function exportOf(t) {
  const out = fs.mkdtempSync(path.join(qaTempRoot, "folioweave-public-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  for (const relative of [...shipped, "index.html", "portfolio/own.webp"]) {
    fs.mkdirSync(path.dirname(path.join(out, relative)), { recursive: true });
    fs.writeFileSync(path.join(out, relative), "");
  }
  return out;
}

async function publicationOf(config) {
  const plan = await prepareContent(root, config);
  return {
    template: plan.extensions.template.id,
    media: new Set(Object.keys(plan.media)),
  };
}

/** The demo profile turned into a shop the way a clean start does: no
 * resume, about, work or photography, with Bottega and its sample content. */
function shop() {
  const config = demo();
  Object.assign(config.features, {
    about: false,
    work: false,
    photography: false,
    resume: false,
  });
  config.template = { id: "bottega", settings: {} };
  return fillFromSample(config, readTemplateSample(root, "bottega"), "bottega");
}

test("every file the framework ships in public/ is classified", () => {
  for (const relative of shipped)
    assert.notEqual(frameworkFile(relative), null, relative);
  // A site's own file is never the framework's to remove.
  assert.equal(frameworkFile("portfolio/own.webp"), null);
  assert.equal(frameworkFile("google1234.html"), null);
});

test("a shop's export leaves out the examples and other templates' files", async (t) => {
  const publication = await publicationOf(shop());
  const out = exportOf(t);
  const removed = removeUnusedPublicFiles(out, publication, out);
  const left = new Set(filesIn(out));
  for (const gone of [
    "assets/demo/example-resume.pdf",
    "templates/refract/font-credit.json",
    "templates/refract/geography-credit.json",
    "templates/refract/continental-geography-credit.json",
    "templates/refract/fonts/dinish-latin.woff2",
    "templates/stack/pocket/bee.webp",
    "templates/ticket-club/punch/scene.webp",
    "assets/bird-cells-new.svg",
    "fonts/caveat-latin-400.woff2",
  ])
    assert.ok(!left.has(gone), `${gone} is published`);
  for (const kept of ["index.html", "portfolio/own.webp", "favicon.ico"])
    assert.ok(left.has(kept), `${kept} is missing`);
  // The sample pictures its content shows stay; examples go exactly when
  // the content does not use them.
  assert.ok(left.has("templates/bottega/sample/assortment.jpg"));
  for (const relative of shipped.filter((file) => frameworkFile(file) === "example"))
    assert.equal(
      left.has(relative),
      publication.media.has(`/${relative}`),
      relative,
    );
  // Folders left empty go too.
  assert.ok(!fs.existsSync(path.join(out, "templates/refract")));
  assert.ok(removed.includes("assets/demo/example-resume.pdf"));
});

test("a site that uses the example resume still publishes it", async (t) => {
  const publication = await publicationOf(demo());
  assert.equal(publication.template, "classic");
  const out = exportOf(t);
  removeUnusedPublicFiles(out, publication, out);
  const left = new Set(filesIn(out));
  for (const kept of [
    "assets/demo/example-resume.pdf",
    "assets/demo/example-resume.svg",
    "assets/bird-cells-new.svg",
    "fonts/caveat-latin-400.woff2",
    "fonts/Caveat-OFL.txt",
  ])
    assert.ok(left.has(kept), `${kept} is missing`);
  for (const gone of [
    "templates/refract/font-credit.json",
    "templates/bottega/sample/assortment.jpg",
  ])
    assert.ok(!left.has(gone), `${gone} is published`);
});

test("templates that share a folder all publish it", () => {
  const none = new Set();
  for (const template of ["refract-dark", "refract-light"])
    assert.ok(
      publishes("templates/refract/font-credit.json", { template, media: none }),
    );
  assert.ok(
    !publishes("templates/refract/font-credit.json", {
      template: "classic",
      media: none,
    }),
  );
});

test("a template's code uses only files published with it", () => {
  const templates = path.join(root, "src/templates");
  const directories = fs
    .readdirSync(templates, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const code = (directory) =>
    filesIn(path.join(templates, directory))
      .filter((file) => /\.(?:[cm]?[jt]sx?|css)$/.test(file))
      .map((file) =>
        fs.readFileSync(path.join(templates, directory, file), "utf8"),
      );
  // A path from the site's root, not an import (`@/templates/…`, `./fonts/…`)
  // or part of an address.
  const reference =
    /(?<![@.\w/])\/((?:templates\/[a-z0-9-]+\/|assets\/|media\/|fonts\/)[^"'`)\s]*)/g;
  let checked = 0;
  for (const directory of directories) {
    // A shared folder (`_refract`) is used by the templates that name it.
    const users = directory.startsWith("_")
      ? directories.filter(
          (other) =>
            !other.startsWith("_") &&
            code(other).some((text) => text.includes(directory)),
        )
      : [directory];
    for (const text of code(directory))
      for (const [, relative] of text.matchAll(reference)) {
        const kind = frameworkFile(relative);
        if (kind === null) continue;
        assert.notEqual(kind, "example", `${directory} uses ${relative}`);
        for (const template of users)
          assert.ok(
            publishes(relative, { template, media: new Set() }),
            `${template} uses ${relative}, which it does not publish`,
          );
        checked += 1;
      }
  }
  assert.ok(checked > 0);
});
