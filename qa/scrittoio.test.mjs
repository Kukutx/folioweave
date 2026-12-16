// Scrittoio, the template for professional practices: its wording in three
// languages, the options its sample uses, the schema.org type each kind of
// practice gets, and the reviews health practices leave out.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as esbuild from "esbuild";
import {
  loadCatalog,
  templatePages,
  validateExtensionOptions,
} from "../src/core/extensions.mjs";

const root = path.resolve(import.meta.dirname, "..");
async function load(file) {
  const bundled = await esbuild.build({
    absWorkingDir: root,
    entryPoints: [path.join(root, file)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString("base64")}`
  );
}
const copy = await load("src/templates/scrittoio/copy.ts");
const scrittoio = await load("src/templates/scrittoio/scrittoio.ts");
const manifest = loadCatalog(root).templates.find(
  (item) => item.id === "scrittoio",
);
const sample = JSON.parse(
  fs.readFileSync(
    path.join(root, "src/templates/scrittoio/sample.json"),
    "utf8",
  ),
);
const settings = sample.template.settings.scrittoio;

test("every label is in the options schema and worded in Italian, English and Chinese", () => {
  const schemaKeys =
    manifest.optionsSchema.properties.labels.propertyNames.enum;
  assert.deepEqual([...schemaKeys].sort(), [...copy.LABEL_KEYS].sort());
  for (const locale of ["it-IT", "en-GB", "zh-CN"]) {
    const text = copy.scrittoioCopy(locale);
    for (const key of copy.LABEL_KEYS)
      assert.ok(text[key]?.trim(), `${locale} has no ${key}`);
  }
  assert.equal(copy.scrittoioCopy("fr-FR").book, "Book an appointment");
});

test("the sample's settings are valid options and publish the services page", () => {
  assert.doesNotThrow(() => validateExtensionOptions(manifest, settings));
  assert.throws(
    () => validateExtensionOptions(manifest, { practice: "bakery" }),
    /scrittoio options are not valid/,
  );
  const pagesFor = (options, store = sample.store) =>
    templatePages({
      template: manifest,
      options,
      profile: {
        store,
        template: { id: "scrittoio", settings: { scrittoio: options } },
      },
    }).map((page) => page.href);
  assert.deepEqual(pagesFor(settings), ["/servizi"]);
  assert.deepEqual(pagesFor({}), ["/services"]);
  assert.deepEqual(pagesFor({}, { ...sample.store, services: undefined }), []);
});

test("the practice names the schema.org type; every practice option has one", () => {
  assert.deepEqual(
    Object.keys(scrittoio.PRACTICES).sort(),
    [...manifest.optionsSchema.properties.practice.enum].sort(),
  );
  assert.equal(scrittoio.PRACTICES.law.type, "LegalService");
  assert.equal(scrittoio.PRACTICES.dentist.type, "Dentist");
});

function context({ options = {}, store = {}, links = [] } = {}) {
  return {
    site: {
      identity: { name: "Studio", role: "Studio legale", locale: "it-IT" },
      location: { timeZone: "Europe/Rome" },
    },
    store: {
      locations: [{ id: "a", name: "Studio", city: "Valfiorita" }],
      ...store,
    },
    pluginLinks: links,
    language: {
      locale: "it-IT",
      path: "",
      label: "Italiano",
      dir: "ltr",
      default: true,
    },
    options,
    capabilities: { writing: false },
  };
}

test("health practices leave out reviews and ratings unless the author turns them on", () => {
  const store = {
    reviews: [{ text: "Bravi.", author: "Anna" }],
    ratings: [{ source: "Google", value: 4.8, asOf: "2026-12-01" }],
  };
  const law = scrittoio.scrittoioOf(
    context({ options: { practice: "law" }, store }),
  );
  assert.equal(law.reviews.length, 1);
  assert.equal(law.ratings.length, 1);
  const dentist = scrittoio.scrittoioOf(
    context({ options: { practice: "dentist" }, store }),
  );
  assert.deepEqual([dentist.reviews, dentist.ratings], [[], []]);
  const shown = scrittoio.scrittoioOf(
    context({ options: { practice: "dentist", reviews: true }, store }),
  );
  assert.equal(shown.reviews.length, 1);
  const hidden = scrittoio.scrittoioOf(
    context({ options: { practice: "law", reviews: false }, store }),
  );
  assert.deepEqual(hidden.reviews, []);
});

test("navigation follows the content; the certified email comes from the legal details", () => {
  const plain = scrittoio.scrittoioOf(context());
  assert.deepEqual(
    plain.nav.map((item) => item.href),
    ["/#stores", "/#contact"],
  );
  const full = scrittoio.scrittoioOf(
    context({
      options: { servicesPath: "servizi" },
      store: {
        services: sample.store.services,
        team: [{ name: "Avv. Laura Rinaldi" }],
        legal: { pec: "studio@pec.example.it" },
      },
    }),
  );
  assert.deepEqual(
    full.nav.map((item) => item.href),
    ["/servizi", "/#team", "/#stores", "/#contact"],
  );
  assert.equal(full.pec, "studio@pec.example.it");
  assert.equal(scrittoio.initials("Avv. Laura Rinaldi"), "LR");
  assert.equal(scrittoio.initials("Dott.ssa Anna  Bianchi Verdi"), "AB");
});
