// What a site publishes of the framework's files in public/
// (scripts/public-files.mjs): the example profile's files only while its
// content uses them, a template's files only with that template, the site's
// own files always.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { generatedOutputs, prepareContent } from "../scripts/content-build.mjs";
import {
  changesPublicInPlace,
  frameworkFile,
  lastPublication,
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
  ...filesIn(path.join(root, "public/templates")).map(
    (relative) => `templates/${relative}`,
  ),
].sort();

/** A site's own files in public/, some in the folders the example uses. */
const OWN = [
  "portfolio/own.webp",
  "google1234.html",
  "media/brochure.pdf",
  "assets/demo/own.svg",
];

/** A shipped file the shop does not use, copied into the build's output but
 * not in the site's public/: the step removes only what public/ has. */
const STRAY = "assets/demo/example-resume.svg";

function temporary(t, name) {
  const directory = fs.mkdtempSync(
    path.join(qaTempRoot, `folioweave-${name}-`),
  );
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function write(directory, relative, contents = "") {
  const file = path.join(directory, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

/** A site's public/ (the shipped files and its own) and a build's output: a
 * copy of it, a page and the stray. */
function siteOf(t) {
  const publicDirectory = temporary(t, "public");
  const out = temporary(t, "out");
  for (const relative of [...shipped, ...OWN]) {
    if (relative !== STRAY) write(publicDirectory, relative);
    write(out, relative);
  }
  write(out, "index.html");
  return { publicDirectory, out };
}

/** The publication a content build of `config` records, read back the way a
 * deploy reads it. */
async function publicationOf(t, config) {
  const plan = await prepareContent(root, config);
  const project = temporary(t, "project");
  const { contents } = generatedOutputs(plan).find(
    (output) => output.target === ".generated/publication.json",
  );
  write(project, ".generated/publication.json", contents);
  return lastPublication(project);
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
  // A site's own file is never the framework's to remove, in whichever folder.
  for (const relative of OWN)
    assert.equal(frameworkFile(relative), null, relative);
});

test("a shop's export leaves out the examples and other templates' files", async (t) => {
  const publication = await publicationOf(t, shop());
  assert.equal(publication.template, "bottega");
  const { publicDirectory, out } = siteOf(t);
  const removed = removeUnusedPublicFiles(out, publication, publicDirectory);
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
    "fonts/Caveat-OFL.txt",
  ])
    assert.ok(!left.has(gone), `${gone} is published`);
  for (const kept of ["index.html", "favicon.ico", STRAY, ...OWN])
    assert.ok(left.has(kept), `${kept} is missing`);
  // The sample pictures its content shows stay; examples go exactly when
  // the content does not use them.
  assert.ok(left.has("templates/bottega/sample/assortment.jpg"));
  for (const relative of shipped.filter(
    (file) => file !== STRAY && frameworkFile(file) === "example",
  ))
    assert.equal(
      left.has(relative),
      publication.media.has(`/${relative}`),
      relative,
    );
  // Folders left empty go too.
  assert.ok(!fs.existsSync(path.join(out, "templates/refract")));
  assert.ok(removed.includes("assets/demo/example-resume.pdf"));
  assert.ok(!removed.includes(STRAY));
});

test("a site that uses the example resume still publishes it", async (t) => {
  const publication = await publicationOf(t, demo());
  assert.equal(publication.template, "classic");
  const { publicDirectory, out } = siteOf(t);
  removeUnusedPublicFiles(out, publication, publicDirectory);
  const left = new Set(filesIn(out));
  for (const kept of [
    "assets/demo/example-resume.pdf",
    "assets/demo/example-resume.svg",
    "assets/bird-cells-new.svg",
    "fonts/caveat-latin-400.woff2",
    "fonts/Caveat-OFL.txt",
    ...OWN,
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
      publishes("templates/refract/font-credit.json", {
        template,
        media: none,
      }),
    );
  assert.ok(
    !publishes("templates/refract/font-credit.json", {
      template: "classic",
      media: none,
    }),
  );
});

test("only a Vercel build on a CI machine changes public/ itself", () => {
  assert.ok(changesPublicInPlace({ VERCEL: "1", CI: "1" }));
  // `vercel build` on someone's own computer sets VERCEL alone.
  assert.ok(!changesPublicInPlace({ VERCEL: "1" }));
  assert.ok(!changesPublicInPlace({ VERCEL: "1", CI: "false" }));
  assert.ok(!changesPublicInPlace({ CI: "true" }));
});

test("code uses only framework files published wherever it runs", () => {
  const source = path.join(root, "src");
  // Content and what is generated from it (sample.json, *.generated.*) goes
  // through the published media instead.
  const code = filesIn(source).filter(
    (file) =>
      /\.(?:[cm]?[jt]sx?|css|json)$/.test(file) &&
      !/(?:^|\/)sample\.json$|\.generated\./.test(file),
  );
  const text = (file) => fs.readFileSync(path.join(source, file), "utf8");
  const templates = [
    ...new Set(
      code
        .filter((file) => file.startsWith("templates/"))
        .map((file) => file.split("/")[1]),
    ),
  ];
  // Who runs a file: one template, the templates that name a shared folder
  // (`_refract`), or every site.
  const usersOf = (file) => {
    if (!file.startsWith("templates/")) return null;
    const directory = file.split("/")[1];
    if (!directory.startsWith("_")) return [directory];
    return templates.filter(
      (other) =>
        !other.startsWith("_") &&
        code.some(
          (candidate) =>
            candidate.startsWith(`templates/${other}/`) &&
            text(candidate).includes(directory),
        ),
    );
  };
  // A file or folder from the site's root, not an import (`@/templates/…`,
  // `./fonts/…`) or part of an address; the query and fragment are not part
  // of the file.
  const reference = /(?<![@.\w/])\/([\w-]+(?:\/[\w.-]+)*(?:\.\w+|\/))/g;
  const seen = new Set();
  for (const file of code) {
    const users = usersOf(file);
    for (const [, relative] of text(file).matchAll(reference)) {
      const kind = frameworkFile(relative);
      if (kind === null) continue;
      seen.add(relative);
      if (users === null) {
        assert.equal(
          kind,
          "icon",
          `${file} uses ${relative}, which not every site publishes`,
        );
        continue;
      }
      assert.notEqual(
        kind,
        "example",
        `${file} uses the example's ${relative}`,
      );
      for (const template of users)
        assert.ok(
          publishes(relative, { template, media: new Set() }),
          `${template} uses ${relative}, which it does not publish`,
        );
    }
  }
  // The scan sees the files and folders templates are known to load.
  for (const relative of [
    "templates/refract/fonts/dinish-latin.woff2",
    "templates/stack/pocket/",
    "templates/ticket-club/punch/scene.webp",
    "assets/bird-cells-new.svg",
    "fonts/caveat-latin-400.woff2",
  ])
    assert.ok(seen.has(relative), `the scan misses ${relative}`);
});
