import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { loadCatalog } from "../src/core/extensions.mjs";
import { DEMO_PROFILE } from "../src/core/profile-files.mjs";
import {
  canonicalLocale,
  languageLabel,
  matchLanguage,
  siteLanguages,
  textDirection,
} from "../src/i18n/locales.mjs";
import {
  applyTranslation,
  createSchemaLookup,
  looksLikeText,
  translatableTexts,
  translationSkeleton,
} from "../src/i18n/translations.mjs";
import {
  loadLanguagePosts,
  postCoverage,
  prepareLanguages,
} from "../scripts/languages.mjs";
import { languageManifest } from "../scripts/content-build.mjs";
import { createLanguageRouting } from "../src/i18n/routing.mjs";
import { format, messageLanguage, pickMessages } from "../src/i18n/format.ts";
import { siteLanguage } from "../src/lib/site-language.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (name) =>
  JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
const schema = read("site.schema.json");
const demo = read(DEMO_PROFILE);
const catalog = loadCatalog(root);
const lookup = createSchemaLookup({ schema, catalog });
const validate = new Ajv2020({
  allErrors: true,
  strict: false,
  validateFormats: false,
}).compile(schema);

const withLanguages = (languages) => {
  const profile = structuredClone(demo);
  profile.site.languages = languages;
  return profile;
};

test("languages: the default comes first and paths follow the language code", () => {
  const { defaultLocale, languages, drafts } = siteLanguages(
    withLanguages([
      { locale: "it-it" },
      { locale: "zh-CN", draft: true },
      { locale: "ar-EG", path: "ar", label: "عربي" },
    ]),
  );
  assert.equal(defaultLocale, "en-US");
  assert.deepEqual(
    languages.map(({ locale, path, label, dir, default: isDefault }) => [
      locale,
      path,
      label,
      dir,
      isDefault,
    ]),
    [
      ["en-US", "en", "English", "ltr", true],
      ["it-IT", "it", "Italiano", "ltr", false],
      ["ar-EG", "ar", "عربي", "rtl", false],
    ],
  );
  assert.deepEqual(
    drafts.map((entry) => [entry.locale, entry.label]),
    [["zh-CN", "中文"]],
  );
});

test("languages: duplicates, shared prefixes and framework paths are refused", () => {
  assert.throws(
    () => siteLanguages(withLanguages([{ locale: "en-US" }])),
    /default language/,
  );
  assert.throws(
    () =>
      siteLanguages(withLanguages([{ locale: "it-IT" }, { locale: "it-it" }])),
    /twice/,
  );
  assert.throws(
    () => siteLanguages(withLanguages([{ locale: "en-GB" }])),
    /both be published under \/en.*en-gb/,
  );
  assert.throws(
    () => siteLanguages(withLanguages([{ locale: "de-DE", path: "api" }])),
    /framework address/,
  );
  assert.throws(() => canonicalLocale("not a tag"), RangeError);
  // Two variants of one language are told apart by region or script.
  const { languages } = siteLanguages(
    withLanguages([
      { locale: "zh-Hans-CN", path: "zh" },
      { locale: "zh-Hant-TW", path: "zh-tw" },
    ]),
  );
  assert.deepEqual(
    languages.slice(1).map((entry) => entry.label),
    ["简体中文", "繁體中文"],
  );
  assert.equal(languageLabel("it-IT"), "Italiano");
  assert.equal(textDirection("he-IL"), "rtl");
});

test("languages: a visitor's preferences match an exact tag, then the language", () => {
  const { languages } = siteLanguages(
    withLanguages([{ locale: "it-IT" }, { locale: "zh-CN" }]),
  );
  assert.equal(matchLanguage(["zh-TW", "en"], languages).locale, "zh-CN");
  assert.equal(matchLanguage(["it-CH"], languages).locale, "it-IT");
  assert.equal(matchLanguage(["fr-FR", "x y z"], languages), null);
});

test("translations: the schemas decide which strings are wording", () => {
  const addresses = new Set(
    translatableTexts(demo, lookup).map((entry) => entry.address),
  );
  for (const address of [
    "site.identity.role",
    "site.navigation[0].label",
    "site.location.city",
    "hero.roleLine[0].text",
    "projects[field-notes].description",
    "projects[field-notes].actions[0].label",
    "seo.keywords[0]",
  ])
    assert.ok(addresses.has(address), `${address} should be translatable`);
  for (const address of [
    "site.identity.locale",
    "site.location.timeZone",
    "site.navigation[0].href",
    "site.navigation[0].sectionId",
    "site.socialLinks[0].icon",
    "site.socialLinks[0].brand",
    "site.themeColor",
    "projects[field-notes].id",
    "projects[field-notes].icon",
    "about.timeline[0].year",
    "hero.portraits[0]",
  ])
    assert.ok(!addresses.has(address), `${address} is not wording`);
  assert.equal(looksLikeText("mailto:hello@example.com"), false);
  assert.equal(looksLikeText("Note: bring the receipt"), true);
  assert.equal(looksLikeText("2026"), false);
});

test("translations: template and plugin options use their own schemas", () => {
  const profile = structuredClone(demo);
  profile.template = {
    id: "bottega",
    settings: {
      bottega: {
        catalogPath: "prodotti",
        wordmark: "plain",
        labels: { navContact: "Contatti" },
        quickActions: [{ title: "Avete questo?", message: "Buongiorno" }],
      },
    },
  };
  const addresses = new Set(
    translatableTexts(profile, lookup).map((entry) => entry.address),
  );
  assert.ok(addresses.has("template.settings.bottega.labels.navContact"));
  assert.ok(addresses.has("template.settings.bottega.quickActions[0].message"));
  assert.ok(!addresses.has("template.settings.bottega.catalogPath"));
  assert.ok(!addresses.has("template.settings.bottega.wordmark"));
});

test("translations: objects merge by key, projects by id, lists by position or whole", () => {
  const result = applyTranslation(
    demo,
    {
      $schema: "ignored",
      site: {
        identity: { role: "Designer di prodotto" },
        navigation: { 0: { label: "Chi sono" } },
      },
      hero: {
        roleLine: [
          { text: "Designer di prodotto presso " },
          demo.hero.roleLine[1],
        ],
      },
      projects: {
        "open-atlas": {
          name: "Open Atlas",
          description: "Un pianificatore di viaggi.",
        },
      },
    },
    lookup,
  );
  assert.deepEqual(result.errors, []);
  assert.equal(result.profile.site.identity.role, "Designer di prodotto");
  assert.equal(result.profile.site.identity.name, demo.site.identity.name);
  assert.equal(result.profile.site.navigation[0].label, "Chi sono");
  assert.equal(result.profile.site.navigation[0].href, "#about");
  assert.equal(result.profile.site.navigation[1].label, "Work");
  assert.equal(
    result.profile.projects.find((project) => project.id === "open-atlas")
      .description,
    "Un pianificatore di viaggi.",
  );
  assert.equal(
    result.profile.hero.roleLine[0].text,
    "Designer di prodotto presso ",
  );
  assert.ok(result.unchanged.includes("projects[open-atlas].name"));
  assert.ok(result.unchanged.includes("hero.roleLine[1].brand.name"));
  assert.ok(result.missing.includes("site.navigation[1].label"));
  assert.ok(!result.missing.includes("hero.roleLine[0].text"));
  assert.equal(result.total, translatableTexts(demo, lookup).length);
  assert.equal(result.total, result.translated + result.missing.length);
  assert.ok(validate(result.profile), JSON.stringify(validate.errors));
  // The source is never changed.
  assert.equal(demo.site.navigation[0].label, "About");
});

test("translations: only text can change, and only where the profile has it", () => {
  const result = applyTranslation(
    demo,
    {
      site: {
        identity: { nickname: "Tu", initials: 3 },
        navigation: { 0: { href: "#work" } },
        themeColor: "#000000",
      },
      projects: [{ name: "x" }],
      features: { work: false },
      about: { timeline: { 9: { title: "x" } } },
    },
    lookup,
  );
  const joined = result.errors.join("\n");
  assert.match(joined, /site\.identity\.nickname does not exist/);
  assert.match(joined, /site\.identity\.initials must be text/);
  assert.match(joined, /site\.navigation\[0\]\.href is an address/);
  assert.match(joined, /site\.themeColor is an address/);
  assert.match(joined, /projects lists items by id/);
  assert.match(joined, /features\.work is not text/);
  assert.match(joined, /about\.timeline is a list/);
  assert.ok(applyTranslation(demo, [], lookup).errors.length);
});

test("translations: a list written whole warns when its links or images change", () => {
  const navigation = demo.site.navigation
    .slice(0, 2)
    .map((item) => ({ ...item, label: item.label.toUpperCase() }));
  const result = applyTranslation(demo, { site: { navigation } }, lookup);
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join("\n"), /site\.navigation links/);
  const reordered = applyTranslation(
    demo,
    { hero: { summary: [...demo.hero.summary].reverse() } },
    lookup,
  );
  assert.deepEqual(reordered.warnings, []);
});

test("translations: a starting file round-trips with nothing missing", () => {
  const skeleton = translationSkeleton(demo, lookup);
  assert.equal(skeleton.site.identity.locale, undefined);
  assert.equal(skeleton.features, undefined);
  assert.equal(typeof skeleton.projects, "object");
  assert.ok(!Array.isArray(skeleton.projects));
  // Links and images are keyed by position and carry only their text;
  // flowing text is copied whole.
  assert.deepEqual(skeleton.site.socialLinks["0"], {
    label: demo.site.socialLinks[0].label,
  });
  assert.ok(Array.isArray(skeleton.hero.summary));
  assert.ok(Array.isArray(skeleton.seo.keywords));
  const result = applyTranslation(demo, skeleton, lookup);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.missing, []);
  assert.equal(result.unchanged.length, result.total);
  assert.deepEqual(result.profile, demo);
});

const prepare = (profile, sources, extra = {}) =>
  prepareLanguages({
    config: profile,
    sources,
    schema,
    catalog,
    validate,
    check() {},
    ...extra,
  });

test("publication: complete translations publish, drafts are checked but held back", () => {
  const profile = withLanguages([
    { locale: "it-IT" },
    { locale: "zh-CN", draft: true },
  ]);
  const complete = translationSkeleton(profile, lookup);
  complete.site.identity.role = "Designer di prodotto";
  const prepared = prepare(profile, {
    "it-IT.json": JSON.stringify(complete),
    "zh-CN.json": JSON.stringify({
      site: { identity: { role: "产品设计师" } },
    }),
  });
  assert.deepEqual(Object.keys(prepared.translations), ["it-IT"]);
  assert.equal(
    prepared.translations["it-IT"].site.identity.role,
    "Designer di prodotto",
  );
  assert.match(prepared.warnings.join("\n"), /zh-CN\.json does not translate/);
  assert.deepEqual(
    prepared.report.map((entry) => [
      entry.locale,
      entry.draft,
      entry.missing.length > 0,
    ]),
    [
      ["it-IT", false, false],
      ["zh-CN", true, true],
    ],
  );
});

test("publication: missing text, stray files and taken paths fail with every problem listed", () => {
  const profile = withLanguages([{ locale: "it-IT" }, { locale: "de-DE" }]);
  assert.throws(
    () =>
      prepare(
        profile,
        {
          "it-IT.json": JSON.stringify({
            site: { identity: { role: "Designer" } },
          }),
          "fr-FR.json": "{}",
          "en-US.json": "{}",
          "nope.json": "{}",
          "de-de.json": "{",
        },
        { takenPaths: ["it"] },
      ),
    (error) => {
      for (const pattern of [
        /\/it is already an address/,
        /it-IT\.json does not translate \d+ texts/,
        /fr-FR\.json translates fr-FR, which site\.languages does not list/,
        /en-US\.json translates en-US, which is the default language/,
        /nope\.json is not named after a language tag/,
        /de-de\.json must be named de-DE\.json/,
        /de-DE\.json is not valid JSON/,
      ])
        assert.match(error.message, pattern);
      return true;
    },
  );
  assert.throws(
    () => prepare(withLanguages([{ locale: "it-IT" }]), {}),
    /it-IT has no translation file/,
  );
  // A translation that breaks the schema or the publication checks is named.
  const profile2 = withLanguages([{ locale: "it-IT" }]);
  const skeleton = translationSkeleton(profile2, lookup);
  skeleton.site.navigation = [{ label: "Solo" }];
  assert.throws(
    () => prepare(profile2, { "it-IT.json": JSON.stringify(skeleton) }),
    /it-IT\.json makes the profile invalid/,
  );
  assert.throws(
    () =>
      prepare(
        profile2,
        { "it-IT.json": JSON.stringify(translationSkeleton(profile2, lookup)) },
        {
          check() {
            throw new Error("Link points to an unpublished route: /x");
          },
        },
      ),
    /it-IT\.json: Link points to an unpublished route/,
  );
});

test("routing: links, prefixes and alternates follow the routes each language has", () => {
  const it = { locale: "it-IT", path: "it", label: "Italiano", dir: "ltr" };
  const zh = { locale: "zh-CN", path: "zh", label: "中文", dir: "ltr" };
  const routing = createLanguageRouting({
    defaultLocale: "it-IT",
    languages: [it, zh],
    routes: { "zh-CN": ["/", "/prodotti"] },
  });
  const { localizeHref, splitPathname, languageAlternates } = routing;
  assert.equal(localizeHref("/", zh), "/zh");
  assert.equal(localizeHref("/#servizi", zh), "/zh#servizi");
  assert.equal(localizeHref("/prodotti?x=1", zh), "/zh/prodotti?x=1");
  // Pages the language does not have, files and other addresses stay as they are.
  for (const href of [
    "/blogs",
    "/district",
    "/portfolio/a.webp",
    "/api/weather",
    "#work",
    "https://example.com/",
    "//example.com",
  ])
    assert.equal(localizeHref(href, zh), href);
  assert.equal(localizeHref("/prodotti", it), "/prodotti");
  assert.deepEqual(splitPathname("/zh/prodotti"), {
    language: zh,
    pathname: "/prodotti",
  });
  assert.deepEqual(splitPathname("/zh"), { language: zh, pathname: "/" });
  // A prerendered default page sees its own prefix; the browser does not.
  assert.deepEqual(splitPathname("/it/prodotti"), {
    language: it,
    pathname: "/prodotti",
  });
  assert.deepEqual(splitPathname("/prodotti"), {
    language: it,
    pathname: "/prodotti",
  });
  assert.deepEqual(
    languageAlternates("/prodotti").map((entry) => entry.href),
    ["/prodotti", "/zh/prodotti"],
  );
  assert.deepEqual(
    languageAlternates("/blogs", { fallbackToHome: true }).map((entry) => [
      entry.href,
      entry.exact,
    ]),
    [
      ["/blogs", true],
      ["/zh", false],
    ],
  );
  assert.equal(routing.isMultilingual, true);
});

test("routing: templates write the site's own addresses through localizeHref", () => {
  // A written-out address such as href="/blogs" or href={tagHref(tag)} leads
  // a page in another language back to the default language's version.
  const written = /\bhref(?:=\{?|:\s*)(?:["'`]\/|tagHref\()/;
  const directory = path.join(root, "src/templates");
  const found = [];
  for (const file of fs.readdirSync(directory, { recursive: true }).map(String))
    if (/\.(tsx?|mjs)$/.test(file)) {
      const lines = fs
        .readFileSync(path.join(directory, file), "utf8")
        .split("\n");
      lines.forEach((line, index) => {
        if (written.test(line))
          found.push(
            `src/templates/${file.replaceAll("\\", "/")}:${index + 1}`,
          );
      });
    }
  assert.deepEqual(found, []);
});

test("wording: a dictionary serves its language's regions, not another script", () => {
  const dictionaries = { en: "en", it: "it", zh: "zh", "pt-BR": "pt-BR" };
  assert.equal(pickMessages(dictionaries, "it-IT"), "it");
  assert.equal(pickMessages(dictionaries, "it-CH"), "it");
  assert.equal(pickMessages(dictionaries, "zh-CN"), "zh");
  assert.equal(pickMessages(dictionaries, "zh-SG"), "zh");
  assert.equal(pickMessages(dictionaries, "zh-TW"), "en");
  assert.equal(pickMessages(dictionaries, "zh-Hant-HK"), "en");
  assert.equal(
    pickMessages({ ...dictionaries, "zh-Hant": "zh-Hant" }, "zh-HK"),
    "zh-Hant",
  );
  assert.equal(pickMessages(dictionaries, "pt-BR"), "pt-BR");
  assert.equal(pickMessages(dictionaries, "pt-PT"), "en");
  assert.equal(pickMessages(dictionaries, "not a tag"), "en");
  // Underscored tags (it_IT) are read like hyphenated ones.
  assert.equal(messageLanguage("it_IT", ["en", "it", "zh"]), "it");
  // The plugins' copy follows the same rule.
  assert.deepEqual(
    ["it-IT", "zh-CN", "zh-TW", "de-DE", "bogus!"].map(siteLanguage),
    ["it", "zh", "en", "en", "en"],
  );
  assert.equal(format("{n} of {total}", { n: 2, total: 5 }), "2 of 5");
  assert.equal(format("{missing}", {}), "{missing}");
});

const post = (title, extra = "") =>
  `---\ntitle: ${title}\ndate: 2026-10-01\ndescription: ${title}.\ntags: [Viaggi]\n${extra}---\n\nTesto.\n`;

/** A site root with `content/blogs/<folder>/<file>` for each entry. */
async function withPosts(files, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "folioweave-posts-"));
  try {
    for (const [name, contents] of Object.entries(files)) {
      const file = path.join(root, "content/blogs", name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);
    }
    return await run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("posts: each language's folder holds its own posts, under its prefix", async () => {
  const languages = siteLanguages(
    withLanguages([{ locale: "it-IT" }, { locale: "zh-CN", draft: true }]),
  );
  await withPosts(
    {
      "it-IT/viaggio.md": post("Viaggio"),
      "it-IT/bozza.md": post("Bozza", "draft: true\n"),
      "zh-CN/lvxing.md": post("旅行"),
      "_drafts/ignored.md": post("Ignored"),
    },
    async (root) => {
      const loaded = await loadLanguagePosts({
        root,
        languages,
        reservedSlugs: [],
      });
      assert.deepEqual(Object.keys(loaded).sort(), ["it-IT", "zh-CN"]);
      assert.deepEqual(
        loaded["it-IT"].posts
          .map((entry) => [entry.href, !!entry.draft])
          .sort(),
        [
          ["/it/blogs/bozza", true],
          ["/it/blogs/viaggio", false],
        ],
      );
      // A draft language's posts are loaded so they are checked too.
      assert.equal(loaded["zh-CN"].language.draft, true);
    },
  );
  await withPosts(
    {
      "it-it/a.md": post("A"),
      "en-US/b.md": post("B"),
      "fr-FR/c.md": post("C"),
      "nope!/d.md": post("D"),
      "zh-CN/e.md": "no front matter",
    },
    async (root) => {
      await assert.rejects(
        loadLanguagePosts({ root, languages, reservedSlugs: [] }),
        (error) => {
          for (const pattern of [
            /content\/blogs\/it-it\/ must be named it-IT/,
            /content\/blogs\/en-US\/ holds posts in the default language/,
            /content\/blogs\/fr-FR\/ holds posts in fr-FR, which site\.languages does not list/,
            /content\/blogs\/nope!\/ is not named after a language tag/,
            /content\/blogs\/zh-CN\//,
          ])
            assert.match(error.message, pattern);
          return true;
        },
      );
    },
  );
  // No folders, no posts.
  await withPosts({}, async (root) =>
    assert.deepEqual(
      await loadLanguagePosts({ root, languages, reservedSlugs: [] }),
      {},
    ),
  );
});

test("posts: coverage lists what a language translates, lacks and adds", () => {
  assert.deepEqual(postCoverage(["a", "b", "c"], ["c", "solo", "a"]), {
    translated: ["a", "c"],
    untranslated: ["b"],
    only: ["solo"],
  });
  assert.deepEqual(postCoverage([], []), {
    translated: [],
    untranslated: [],
    only: [],
  });
});

test("posts: the manifest and routing know which posts each language has", () => {
  const languages = siteLanguages(
    withLanguages([{ locale: "it-IT" }, { locale: "zh-CN" }]),
  );
  const extensions = {
    template: { pages: [] },
    plugins: [],
    profile: {},
    options: {},
  };
  const manifest = languageManifest(
    languages,
    ["/", "/blogs", "/blogs/hello", "/blogs/tag/travel"],
    extensions,
    {
      // A translation of /blogs/hello, and a post only Italian has.
      "it-IT": ["/blogs", "/blogs/hello", "/blogs/solo", "/blogs/tag/viaggi"],
    },
  );
  assert.deepEqual(manifest.routes, {
    "it-IT": [
      "/",
      "/blogs",
      "/blogs/hello",
      "/blogs/solo",
      "/blogs/tag/viaggi",
    ],
    "zh-CN": ["/"],
  });
  assert.deepEqual(manifest.exclusive, ["/blogs/solo", "/blogs/tag/viaggi"]);
  // Without language-only posts the manifest stays as it was.
  assert.equal(
    "exclusive" in languageManifest(languages, ["/"], extensions),
    false,
  );

  const routing = createLanguageRouting(manifest);
  const [en, it, zh] = routing.languages;
  assert.equal(routing.hasRoute(en, "/blogs/hello"), true);
  assert.equal(routing.hasRoute(en, "/blogs/solo"), false);
  assert.equal(routing.hasRoute(it, "/blogs/solo"), true);
  assert.deepEqual(routing.exclusiveRoutes, manifest.exclusive);
  assert.equal(routing.localizeHref("/blogs", it), "/it/blogs");
  assert.equal(
    routing.localizeHref("/blogs/hello#intro", it),
    "/it/blogs/hello#intro",
  );
  // Chinese has no blog: its links keep the default language's.
  assert.equal(routing.localizeHref("/blogs", zh), "/blogs");
  // Written with the prefix already, a link stays as it is.
  assert.equal(routing.localizeHref("/it/blogs/solo", it), "/it/blogs/solo");
  assert.deepEqual(
    routing.languageAlternates("/blogs/hello").map((entry) => entry.href),
    ["/blogs/hello", "/it/blogs/hello"],
  );
  assert.deepEqual(
    routing.languageAlternates("/blogs/solo").map((entry) => entry.href),
    ["/it/blogs/solo"],
  );
});
