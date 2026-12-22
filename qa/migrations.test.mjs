// site-names: keep (old profile file names are the subject of these tests).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  PROFILE_MIGRATIONS,
  legacyProfileFiles,
  migrateProfile,
  pendingMigrations,
  renameLegacyProfileFiles,
} from "../src/core/migrations.mjs";
import { prepareContent } from "../scripts/content-build.mjs";
import { loadCatalog } from "../src/core/extensions.mjs";
import {
  applyTranslation,
  createSchemaLookup,
} from "../src/i18n/translations.mjs";
import { demoProjectFixture, updateFixture } from "./project-fixture.mjs";
import { qaTempRoot } from "./temp-directory.mjs";
import { DEMO_PROFILE, PROFILE_FILE } from "../src/core/profile-files.mjs";

const demo = JSON.parse(fs.readFileSync(DEMO_PROFILE, "utf8"));

const olderProfile = () => {
  const profile = structuredClone(demo);
  profile.$schema = "./portfolio.schema.json";
  profile.features.demoRoutes = false;
  profile.seo.caseStudiesDescription = "Selected work.";
  profile.site.navigation[0].demoOnly = false;
  return profile;
};

test("migration ids are unique and the demo profile is current", () => {
  const ids = PROFILE_MIGRATIONS.map((migration) => migration.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(pendingMigrations(demo), []);
});

test("an older profile is migrated to the current format once, without touching the original", () => {
  const older = olderProfile();
  const before = structuredClone(older);
  const { profile, applied } = migrateProfile(older);
  assert.deepEqual(applied, ["site-schema-name", "retire-example-routes"]);
  assert.deepEqual(profile, demo);
  assert.deepEqual(older, before);
  assert.deepEqual(migrateProfile(profile).applied, []);
});

test("Atelier's team moves into the store block, every portrait described", () => {
  const older = structuredClone(demo);
  older.store = { locations: [] };
  older.template = {
    id: "atelier",
    settings: {
      atelier: {
        palette: "sage",
        team: [
          {
            name: "Elena Fabbri",
            role: "Colore",
            image: { src: "/assets/elena.jpg", alt: "" },
          },
          {
            name: "Sara Neri",
            image: { src: "/assets/sara.jpg", alt: "Sara" },
          },
        ],
      },
    },
  };
  const { profile, translations } = migrateProfile(older, undefined, {
    "en-GB.json": JSON.stringify({
      template: { settings: { atelier: { team: { 0: { role: "Colour" } } } } },
    }),
  });
  assert.deepEqual(profile.store.team, [
    {
      name: "Elena Fabbri",
      role: "Colore",
      image: { src: "/assets/elena.jpg", alt: "Elena Fabbri" },
    },
    { name: "Sara Neri", image: { src: "/assets/sara.jpg", alt: "Sara" } },
  ]);
  assert.deepEqual(profile.template.settings, { atelier: { palette: "sage" } });
  // The new description is text the translation must carry too.
  assert.deepEqual(JSON.parse(translations["en-GB.json"]), {
    store: {
      team: { 0: { role: "Colour", image: { alt: "Elena Fabbri" } } },
    },
  });
});

test("a complete translation of the team stays complete when its portraits are described", () => {
  const older = structuredClone(demo);
  older.store = { locations: [] };
  const portrait = (src, alt) => ({ src, alt });
  older.template = {
    id: "atelier",
    settings: {
      atelier: {
        team: [
          {
            name: "Elena Fabbri",
            role: "Colore",
            image: portrait("/assets/elena.jpg", ""),
          },
          {
            name: "Sara Neri",
            role: "Taglio",
            image: portrait("/assets/sara.jpg", "Sara al lavoro"),
          },
        ],
      },
    },
  };
  // Keyed by position, as `folio language add` writes it, and written whole.
  const byPosition = {
    0: { name: "埃莱娜·法布里", role: "染发" },
    1: { name: "萨拉·内里", role: "剪发", image: { alt: "萨拉在工作" } },
  };
  const whole = [
    {
      name: "Elena Fabbri",
      role: "Colour",
      image: portrait("/assets/elena.jpg", ""),
    },
    {
      name: "Sara Neri",
      role: "Cut",
      image: portrait("/assets/sara.jpg", "Sara at work"),
    },
  ];
  const team = (list) =>
    JSON.stringify({ template: { settings: { atelier: { team: list } } } });
  const { profile, translations } = migrateProfile(older, undefined, {
    "zh-CN.json": team(byPosition),
    "en-GB.json": team(whole),
  });
  const lookup = createSchemaLookup({
    schema: JSON.parse(fs.readFileSync("site.schema.json", "utf8")),
    catalog: loadCatalog(process.cwd()),
  });
  for (const [name, alts] of [
    ["zh-CN.json", ["埃莱娜·法布里", "萨拉在工作"]],
    ["en-GB.json", ["Elena Fabbri", "Sara at work"]],
  ]) {
    const merged = applyTranslation(
      profile,
      JSON.parse(translations[name]),
      lookup,
    );
    assert.deepEqual(merged.errors, [], name);
    assert.deepEqual(
      merged.missing.filter((address) => address.startsWith("store.team")),
      [],
      name,
    );
    assert.deepEqual(
      merged.profile.store.team.map((person) => person.image.alt),
      alts,
      name,
    );
  }
});

test("the content build names the upgrade when an older profile no longer validates", async () => {
  await assert.rejects(
    prepareContent(process.cwd(), olderProfile()),
    /older format\. Run npm run folio -- upgrade to apply: site-schema-name, retire-example-routes/,
  );
});

test("a profile under its old file name is renamed once, and the build says how", async (t) => {
  const root = fs.mkdtempSync(path.join(qaTempRoot, "legacy-profile-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "portfolio.json"), "{}\n");
  await assert.rejects(
    prepareContent(root),
    /portfolio\.json is now site\.json\. Run npm run folio -- upgrade/,
  );
  assert.deepEqual(renameLegacyProfileFiles(root), [
    ["portfolio.json", "site.json"],
  ]);
  assert.equal(fs.readFileSync(path.join(root, "site.json"), "utf8"), "{}\n");
  assert.deepEqual(legacyProfileFiles(root), []);
  // Both names present is a conflict for the author, not a rename.
  fs.writeFileSync(path.join(root, "portfolio.json"), "{}\n");
  assert.deepEqual(legacyProfileFiles(root), []);
});

const lodging = () => {
  const profile = structuredClone(demo);
  profile.store = { locations: [] };
  profile.template = {
    id: "locanda",
    settings: {
      locanda: {
        roomsPath: "camere",
        rooms: [{ id: "fico", name: "Camera Fico", guests: 2 }],
        legal: { vat: "00000000000", cin: "IT000000C2EXAMPLE1" },
      },
      tavola: { legal: { vat: "11111111111" } },
    },
  };
  profile.plugins = {
    booking: {
      enabled: true,
      options: {
        kind: "stay",
        rooms: [{ id: "fico", name: "Fico", detail: "2 ospiti" }],
      },
    },
  };
  return profile;
};

test("registration details and rooms move into the store block, with their translations", () => {
  const english = {
    template: {
      settings: {
        locanda: {
          rooms: { fico: { name: "Fig room" } },
          legal: { name: "Casa Gelso" },
        },
      },
    },
    plugins: { booking: { options: { rooms: { fico: { name: "Fig" } } } } },
  };
  const { profile, applied, translations } = migrateProfile(
    lodging(),
    undefined,
    { "en-GB.json": JSON.stringify(english), "zh-CN.json": "{}\n" },
  );
  assert.deepEqual(applied, ["store-legal-and-rooms"]);
  // The active template's details win; Locanda's rooms win over the form's.
  assert.deepEqual(profile.store, {
    locations: [],
    rooms: [{ id: "fico", name: "Camera Fico", guests: 2 }],
    legal: { vat: "00000000000", cin: "IT000000C2EXAMPLE1" },
  });
  assert.deepEqual(profile.template.settings, {
    locanda: { roomsPath: "camere" },
  });
  assert.deepEqual(profile.plugins.booking.options, { kind: "stay" });
  // Registration numbers are not translated; untouched files stay as they are.
  assert.deepEqual(Object.keys(translations), ["en-GB.json"]);
  assert.deepEqual(JSON.parse(translations["en-GB.json"]), {
    store: { rooms: { fico: { name: "Fig room" } } },
  });
  assert.deepEqual(migrateProfile(profile).applied, []);
});

test("the booking form's rooms fill the store block when no template lists any", () => {
  const older = lodging();
  older.template = { id: "classic" };
  older.plugins.booking.options.rooms[0].guests = 2;
  const { profile, translations } = migrateProfile(older, undefined, {
    "it-IT.json": JSON.stringify({
      plugins: {
        booking: { options: { rooms: [{ name: "Fico", detail: "2 posti" }] } },
      },
    }),
  });
  assert.deepEqual(profile.store.rooms, [
    { id: "fico", name: "Fico", guests: 2, summary: "2 ospiti" },
  ]);
  assert.equal(profile.store.legal, undefined);
  assert.deepEqual(JSON.parse(translations["it-IT.json"]), {
    store: { rooms: [{ name: "Fico", summary: "2 posti" }] },
  });
  // A store block with its own rooms keeps them.
  const own = lodging();
  own.store.rooms = [{ id: "torre", name: "Torre" }];
  own.store.legal = { vat: "22222222222" };
  const kept = migrateProfile(own).profile.store;
  assert.deepEqual(kept.rooms, [{ id: "torre", name: "Torre" }]);
  assert.deepEqual(kept.legal, { vat: "22222222222" });
});

test("the content build names the upgrade when a moved option no longer validates", async () => {
  const older = structuredClone(demo);
  older.plugins = {
    ...older.plugins,
    booking: {
      enabled: true,
      options: { kind: "stay", rooms: [{ id: "fico", name: "Fico" }] },
    },
  };
  await assert.rejects(
    prepareContent(process.cwd(), older),
    /older format\. Run npm run folio -- upgrade to apply: store-legal-and-rooms\. Details: booking options are not valid/,
  );
});

test("upgrading rewrites the translation files with the profile", async (t) => {
  const { target } = await demoProjectFixture(t, (profile) => {
    profile.site.languages = [{ locale: "it-IT", draft: true }];
    profile.store = { locations: [] };
    profile.plugins = {
      ...profile.plugins,
      booking: {
        enabled: true,
        options: {
          kind: "stay",
          rooms: [{ id: "fico", name: "Fig room", detail: "Garden view" }],
        },
      },
    };
    return profile;
  });
  const translation = path.join(target, "content/translations/it-IT.json");
  fs.mkdirSync(path.dirname(translation), { recursive: true });
  fs.writeFileSync(
    translation,
    JSON.stringify({
      plugins: {
        booking: {
          options: {
            rooms: { fico: { name: "Camera Fico", detail: "Vista giardino" } },
          },
        },
      },
    }),
  );
  const upgrade = (options) =>
    updateFixture(target, (profile) => migrateProfile(profile).profile, {
      ...options,
      translate: (sources, previous) =>
        migrateProfile(previous, undefined, sources).translations,
    });
  const before = fs.readFileSync(translation, "utf8");
  const preview = await upgrade({ dryRun: true });
  assert.deepEqual(Object.keys(preview.translations), ["it-IT.json"]);
  assert.equal(fs.readFileSync(translation, "utf8"), before);
  await upgrade();
  const profile = JSON.parse(
    fs.readFileSync(path.join(target, PROFILE_FILE), "utf8"),
  );
  assert.deepEqual(profile.store.rooms, [
    { id: "fico", name: "Fig room", summary: "Garden view" },
  ]);
  assert.deepEqual(JSON.parse(fs.readFileSync(translation, "utf8")), {
    store: {
      rooms: { fico: { name: "Camera Fico", summary: "Vista giardino" } },
    },
  });
  assert.equal(
    fs.existsSync(path.join(target, ".generated/profile-update.json")),
    false,
  );
});

test("questions and client quotes move into the store block, the active template's first", () => {
  const older = structuredClone(demo);
  older.store = { locations: [] };
  older.template = {
    id: "locanda",
    settings: {
      atelier: {
        faqs: [{ question: "Atelier?", answer: "Sì." }],
        quotes: [{ text: "Brava.", author: "Chiara" }],
      },
      locanda: {
        palette: "clay",
        faqs: [{ question: "Colazione?", answer: "Dalle 8." }],
      },
      tavola: { quotes: [{ text: "Buono.", author: "Luca" }] },
    },
  };
  const { profile, applied, translations } = migrateProfile(older, undefined, {
    "en-GB.json": JSON.stringify({
      template: {
        settings: {
          locanda: { faqs: [{ question: "Breakfast?", answer: "From 8." }] },
          atelier: { faqs: [{ question: "Atelier?", answer: "Yes." }] },
        },
      },
    }),
  });
  assert.deepEqual(applied, ["store-faqs-reviews-and-team"]);
  assert.deepEqual(profile.store.faqs, [
    { question: "Colazione?", answer: "Dalle 8." },
  ]);
  // Locanda had no quotes: the first other template with some gives them.
  assert.deepEqual(profile.store.reviews, [{ text: "Buono.", author: "Luca" }]);
  assert.deepEqual(profile.template.settings, { locanda: { palette: "clay" } });
  assert.deepEqual(JSON.parse(translations["en-GB.json"]), {
    store: { faqs: [{ question: "Breakfast?", answer: "From 8." }] },
  });
  assert.deepEqual(migrateProfile(profile).applied, []);
});
