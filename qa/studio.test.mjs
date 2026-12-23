import assert from "node:assert/strict";
import test from "node:test";
import {
  editableBlocks,
  readableError,
  replaceBlock,
  RESERVED_BLOCKS,
} from "../scripts/profile-edit.mjs";

const profile = {
  $schema: "./site.schema.json",
  site: { identity: { name: "A" } },
  hero: { summary: [] },
  template: { id: "classic" },
  plugins: { music: { enabled: true } },
};

test("Studio lists the content blocks, not the template or plugins", () => {
  assert.deepEqual(editableBlocks(profile), ["site", "hero"]);
  for (const key of RESERVED_BLOCKS)
    assert.ok(!editableBlocks(profile).includes(key));
});

test("a block is replaced on a copy and keeps its position", () => {
  const next = replaceBlock(profile, "site", { identity: { name: "B" } });
  assert.equal(next.site.identity.name, "B");
  assert.equal(profile.site.identity.name, "A");
  assert.deepEqual(Object.keys(next), Object.keys(profile));
});

test("a new block is added and an existing one can be removed", () => {
  assert.deepEqual(replaceBlock(profile, "store", { tagline: "x" }).store, {
    tagline: "x",
  });
  assert.ok(!("hero" in replaceBlock(profile, "hero", null, { remove: true })));
});

test("reserved, malformed and empty edits are refused", () => {
  assert.throws(
    () => replaceBlock(profile, "template", {}),
    /templates and plugins/,
  );
  assert.throws(
    () => replaceBlock(profile, "plugins", {}),
    /templates and plugins/,
  );
  assert.throws(
    () => replaceBlock(profile, "$schema", "x"),
    /Not a profile block/,
  );
  assert.throws(
    () => replaceBlock(profile, "__proto__", {}),
    /Not a profile block/,
  );
  assert.throws(() => replaceBlock(profile, "site"), /No value/);
});

test("schema errors read as one line per problem", () => {
  const raw = `Invalid site profile: ${JSON.stringify([
    { instancePath: "/hero", message: "must be object", params: {} },
    {
      instancePath: "/site/identity",
      message: "must NOT have additional properties",
      params: { additionalProperty: "nickname" },
    },
  ])}`;
  assert.equal(
    readableError(raw),
    "hero: must be object\nsite › identity: must NOT have additional properties (nickname)",
  );
  assert.equal(readableError("Something else"), "Something else");
});

// The content editor's parts, saved through the same validation as a build,
// in a copy of the project (a feature branch, where any profile publishes).
import fs from "node:fs";
import path from "node:path";
import {
  contentParts,
  parseProfile,
  saveContentPart,
} from "../scripts/studio-content.mjs";
import { addLanguage } from "../scripts/language-cli.mjs";
import { updateProfile } from "../scripts/profile-edit.mjs";
import { readTemplateSample } from "../scripts/template-sample.mjs";
import { projectSandbox } from "./project-sandbox.mjs";

function studioProject(t) {
  const previous = process.env.BOUNDARY_TARGET;
  process.env.BOUNDARY_TARGET = "studio-test";
  t.after(() => {
    if (previous === undefined) delete process.env.BOUNDARY_TARGET;
    else process.env.BOUNDARY_TARGET = previous;
  });
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "log", () => {});
  return projectSandbox(t, "studio-");
}

const readProfile = (root) =>
  JSON.parse(fs.readFileSync(path.join(root, "site.json"), "utf8"));
const find = (content, kind, key) =>
  content.parts.find((part) => part.kind === kind && part.key === key);

test("Studio offers a block the template needs, starting from its sample", async (t) => {
  const root = studioProject(t);
  // As if the author had typed another template into site.json by hand.
  const profile = readProfile(root);
  profile.template = { id: "tavola", settings: {} };
  fs.writeFileSync(path.join(root, "site.json"), `${JSON.stringify(profile, null, 2)}\n`);
  const content = await contentParts(root);
  const store = find(content, "block", "store");
  assert.equal(store.missing, true);
  assert.equal(store.required, true);
  assert.deepEqual(store.value, readTemplateSample(root, "tavola").store);
  assert.ok(find(content, "settings", "tavola"), "the template's settings");
  await saveContentPart(root, "block", "store", {
    value: store.value,
    version: content.version,
  });
  assert.deepEqual(readProfile(root).store, store.value);
  assert.equal(find(await contentParts(root), "block", "store").missing, undefined);
});

test("template settings and plugin options are edited and checked against their schemas", async (t) => {
  const root = studioProject(t);
  const policyUrl = "https://example.com/privacy";
  await updateProfile(root, (candidate) => ({
    ...candidate,
    plugins: { consent: { enabled: true, options: { policyUrl } } },
  }));
  let content = await contentParts(root);
  assert.ok(find(content, "settings", "classic"));
  assert.deepEqual(find(content, "options", "consent").value, { policyUrl });
  const before = fs.readFileSync(path.join(root, "site.json"), "utf8");
  await assert.rejects(
    saveContentPart(root, "options", "consent", {
      value: { policyUrl, maxAgeDays: 9999 },
      version: content.version,
    }),
    /maxAgeDays/,
  );
  assert.equal(fs.readFileSync(path.join(root, "site.json"), "utf8"), before);
  await saveContentPart(root, "options", "consent", {
    value: { policyUrl, maxAgeDays: 90 },
    version: content.version,
  });
  assert.equal(readProfile(root).plugins.consent.options.maxAgeDays, 90);
  assert.equal(readProfile(root).plugins.consent.enabled, true);
  await assert.rejects(
    saveContentPart(root, "options", "consent", { value: {}, version: content.version }),
    /changed since this page loaded/,
  );
  content = await contentParts(root);
  await assert.rejects(
    saveContentPart(root, "options", "music", { value: {}, version: content.version }),
    /not enabled/,
  );
  await assert.rejects(
    saveContentPart(root, "settings", "tavola", { value: {}, version: content.version }),
    /not the current template/,
  );
  await assert.rejects(
    saveContentPart(root, "settings", "classic", { value: [], version: content.version }),
    /JSON object/,
  );
});

test("a translation is edited with its coverage, and a broken one is put back", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  let content = await contentParts(root);
  const italian = find(content, "translation", "it-IT");
  assert.equal(italian.draft, true);
  assert.ok(italian.total > 0);
  assert.equal(italian.unchanged.length, italian.total, "it starts with the current wording");
  const file = path.join(root, "content/translations/it-IT.json");
  const before = fs.readFileSync(file, "utf8");
  await assert.rejects(
    saveContentPart(root, "translation", "it-IT", {
      value: { ...italian.value, notAField: "x" },
      version: content.version,
    }),
  );
  assert.equal(fs.readFileSync(file, "utf8"), before, "the file is put back");
  const value = structuredClone(italian.value);
  value.seo.description = "Un sito di prova.";
  await saveContentPart(root, "translation", "it-IT", { value, version: content.version });
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).seo.description, "Un sito di prova.");
  content = await contentParts(root);
  assert.equal(
    find(content, "translation", "it-IT").unchanged.length,
    italian.unchanged.length - 1,
  );
  await assert.rejects(
    saveContentPart(root, "translation", "fr-FR", { value: {}, version: content.version }),
    /not one of the site's languages/,
  );
});

test("a translation edited elsewhere during a save is never overwritten", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  const file = path.join(root, "content/translations/it-IT.json");
  const { version, parts } = await contentParts(root);
  const italian = parts.find((part) => part.kind === "translation").value;
  const elsewhere = `${JSON.stringify({ ...italian, seo: { description: "Da un altro editor." } }, null, 2)}\n`;
  // Serialising the value is the last step before the file is written, so
  // this is another editor saving after Studio's version check.
  const value = {
    toJSON: () => {
      fs.writeFileSync(file, elsewhere);
      return italian;
    },
  };
  await assert.rejects(
    saveContentPart(root, "translation", "it-IT", { value, version }),
    /changed/,
  );
  assert.equal(fs.readFileSync(file, "utf8"), elsewhere);
  assert.equal(fs.existsSync(path.join(root, ".generated/project.lock")), false);
});

test("a language without a file gets one, and loses it when the save fails", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  const file = path.join(root, "content/translations/it-IT.json");
  const { value } = find(await contentParts(root), "translation", "it-IT");
  fs.rmSync(path.dirname(file), { recursive: true });
  const { version } = await contentParts(root);
  await assert.rejects(
    saveContentPart(root, "translation", "it-IT", {
      value: { ...value, notAField: "x" },
      version,
    }),
  );
  assert.equal(fs.existsSync(file), false, "refused before anything is written");
  // Another publication holds the content lock: this one fails after the
  // translation is written, and takes the new file away again.
  const contentLock = path.join(root, ".generated/content.lock");
  fs.writeFileSync(contentLock, "");
  await assert.rejects(
    saveContentPart(root, "translation", "it-IT", { value, version }),
    /lock/i,
  );
  fs.rmSync(contentLock);
  assert.equal(fs.existsSync(file), false, "taken away after a failed publication");
  await saveContentPart(root, "translation", "it-IT", { value, version });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), value);
  // Beside another language's file, whichever of the two comes first by name.
  await addLanguage(root, "de-DE");
  const german = path.join(root, "content/translations/de-DE.json");
  const { value: words } = find(await contentParts(root), "translation", "de-DE");
  fs.rmSync(german);
  await saveContentPart(root, "translation", "de-DE", {
    value: words,
    version: (await contentParts(root)).version,
  });
  assert.deepEqual(JSON.parse(fs.readFileSync(german, "utf8")), words);
});

test("a site.json that is not JSON is named, not just its broken place", () => {
  assert.deepEqual(parseProfile('{"site": {}}'), { site: {} });
  assert.throws(
    () => parseProfile('{"site": {'),
    /^Error: site\.json is not valid JSON: .+ Correct the file, then reload this page\.$/,
  );
});
