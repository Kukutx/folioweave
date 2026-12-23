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
import { spawn } from "node:child_process";
import http from "node:http";
import { createServer } from "node:net";
import path from "node:path";
import {
  contentParts,
  parseProfile,
  saveContentPart,
} from "../scripts/studio-content.mjs";
import { listedParts, partId, startingPoint } from "../scripts/studio/parts.mjs";
import { addLanguage } from "../scripts/language-cli.mjs";
import { updateProfile } from "../scripts/profile-edit.mjs";
import { readBody } from "../scripts/request-body.mjs";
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

/** Lets another editor save `text` to `file` at the moment `when` names. */
function editElsewhere(t, method, when, file, text) {
  const real = fs.promises[method];
  let calls = 0;
  t.mock.method(fs.promises, method, async (...args) => {
    const result = await real.apply(fs.promises, args);
    if (when(args, () => ++calls)) fs.writeFileSync(file, text);
    return result;
  });
}

test("a translation edited elsewhere before the save takes the lock stops it", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  const file = path.join(root, "content/translations/it-IT.json");
  const { version, parts } = await contentParts(root);
  const { value } = parts.find((part) => part.kind === "translation");
  const elsewhere = `${JSON.stringify({ ...value, seo: { description: "Altrove." } }, null, 2)}\n`;
  // Studio reads site.json for its version check, then again under the lock.
  const profile = path.join(root, "site.json");
  editElsewhere(
    t,
    "readFile",
    ([from], count) => from === profile && count() === 2,
    file,
    elsewhere,
  );
  await assert.rejects(
    saveContentPart(root, "translation", "it-IT", { value, version }),
    /changed since this page loaded/,
  );
  assert.equal(fs.readFileSync(file, "utf8"), elsewhere);
});

test("a failed publication leaves what another editor saved meanwhile", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  const file = path.join(root, "content/translations/it-IT.json");
  const { version, parts } = await contentParts(root);
  const { value } = parts.find((part) => part.kind === "translation");
  const elsewhere = `${JSON.stringify({ ...value, seo: { description: "Altrove." } }, null, 2)}\n`;
  editElsewhere(t, "rename", ([, to]) => to === file, file, elsewhere);
  await assert.rejects(
    saveContentPart(root, "translation", "it-IT", {
      value: { ...value, seo: { description: "Dallo Studio." } },
      version,
    }),
    /changed/,
  );
  assert.equal(fs.readFileSync(file, "utf8"), elsewhere);
  assert.equal(
    fs.existsSync(path.join(root, ".generated/profile-update.json")),
    false,
  );
});

test("what another editor saves while a save is being staged stays", async (t) => {
  const root = studioProject(t);
  const profile = path.join(root, "site.json");
  const { version, parts } = await contentParts(root);
  const { value } = parts.find((part) => part.key === "seo");
  const elsewhere = JSON.stringify(readProfile(root));
  editElsewhere(
    t,
    "writeFile",
    ([to]) => path.basename(String(to)) === "profile-next.json",
    profile,
    elsewhere,
  );
  await assert.rejects(
    saveContentPart(root, "block", "seo", {
      value: { ...value, description: "From Studio." },
      version,
    }),
    /changed/,
  );
  assert.equal(fs.readFileSync(profile, "utf8"), elsewhere);
  assert.equal(fs.existsSync(path.join(root, ".generated/project.lock")), false);
});

test("a save that cannot be staged leaves nothing that blocks the next one", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  const profile = path.join(root, "site.json");
  const before = fs.readFileSync(profile, "utf8");
  const content = await contentParts(root);
  const { value } = find(content, "block", "seo");
  const save = (description) =>
    saveContentPart(root, "block", "seo", {
      value: { ...value, description },
      version: content.version,
    });
  // A full disk, before and after the journal fits on it.
  const write = fs.promises.writeFile;
  for (const full of ["profile-update.json", "profile-next.json"]) {
    const mock = t.mock.method(fs.promises, "writeFile", async (file, ...rest) => {
      if (path.basename(String(file)) !== full)
        return write.call(fs.promises, file, ...rest);
      await write.call(fs.promises, file, "", rest[1]);
      throw Object.assign(new Error("No space left"), { code: "ENOSPC" });
    });
    await assert.rejects(save("Too much."), /No space left/);
    mock.mock.restore();
    assert.equal(fs.readFileSync(profile, "utf8"), before);
    assert.deepEqual(
      fs
        .readdirSync(path.join(root, ".generated"))
        .filter((name) => /^(?:profile-|project\.lock)/.test(name)),
      [],
    );
  }
  await save("It fits again.");
});

test("a translation is saved while another program holds site.json", async (t) => {
  const root = studioProject(t);
  await addLanguage(root, "it-IT");
  const profile = path.join(root, "site.json");
  // As its author wrote it, not as JSON.stringify does.
  const source = JSON.stringify(JSON.parse(fs.readFileSync(profile, "utf8")));
  fs.writeFileSync(profile, source);
  const { version, parts } = await contentParts(root);
  const { value } = parts.find((part) => part.kind === "translation");
  const rename = fs.promises.rename;
  const journals = [];
  t.mock.method(fs.promises, "rename", async (from, to) => {
    // Windows refuses to replace a file that is open elsewhere.
    if (to === profile)
      throw Object.assign(new Error("In use"), { code: "EPERM" });
    if (to.endsWith("it-IT.json"))
      journals.push(
        JSON.parse(
          fs.readFileSync(path.join(root, ".generated/profile-update.json")),
        ),
      );
    return rename.call(fs.promises, from, to);
  });
  const file = path.join(root, "content/translations/it-IT.json");
  const old = fs.readFileSync(file, "utf8");
  const saved = { ...value, seo: { description: "Dallo Studio." } };
  await saveContentPart(root, "translation", "it-IT", { value: saved, version });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), saved);
  assert.equal(fs.readFileSync(profile, "utf8"), source);

  // The journal tells a new file, which a recovery takes away, from an old one.
  fs.rmSync(file);
  const { version: without } = await contentParts(root);
  await saveContentPart(root, "translation", "it-IT", { value, version: without });
  assert.deepEqual(
    journals.map(
      (journal) => journal.translations["content/translations/it-IT.json"].previous,
    ),
    [old, null],
  );
});

test("a language that cannot be added leaves no file, unless its author edited it", async (t) => {
  const root = studioProject(t);
  const file = path.join(root, "content/translations/it-IT.json");
  // Another publication holds the content lock, so this one fails.
  fs.mkdirSync(path.join(root, ".generated"), { recursive: true });
  fs.writeFileSync(path.join(root, ".generated/content.lock"), "");
  await assert.rejects(addLanguage(root, "it-IT"), /lock/i);
  assert.equal(fs.existsSync(file), false);
  editElsewhere(t, "rename", ([, to]) => to === file, file, "{}\n");
  await assert.rejects(addLanguage(root, "it-IT"), /changed/);
  assert.equal(fs.readFileSync(file, "utf8"), "{}\n");
});

test("a save arrives whole however the network cuts it, or is refused by its size", async (t) => {
  const server = http.createServer(async (request, response) => {
    const answer = await readBody(request, 1000).catch((error) => ({
      error: error.message,
    }));
    response.end(JSON.stringify(answer));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const send = (body, cut, headers = { "Content-Length": body.length }) =>
    new Promise((resolve, reject) => {
      const request = http.request(
        {
          port: server.address().port,
          host: "127.0.0.1",
          method: "POST",
          headers,
        },
        async (response) => {
          let text = "";
          for await (const chunk of response) text += chunk;
          resolve(JSON.parse(text));
        },
      );
      request.on("error", reject);
      request.write(body.subarray(0, cut));
      setTimeout(() => request.end(body.subarray(cut)), 50);
    });
  const value = { text: "把网站的一部分改好" };
  const body = Buffer.from(JSON.stringify(value));
  // Two bytes into the first of its three-byte characters.
  assert.deepEqual(await send(body, body.indexOf("把") + 2), value);
  const declared = await send(Buffer.alloc(2_000_000, "x"), 10);
  assert.match(declared.error, /more than 1 KB/);
  const undeclared = await send(Buffer.alloc(2_000, "x"), 10, {});
  assert.match(undeclared.error, /more than 1 KB/);
});

test("a site.json that is not JSON is named, not just its broken place", () => {
  assert.deepEqual(parseProfile('{"site": {}}'), { site: {} });
  assert.throws(
    () => parseProfile('{"site": {'),
    /^Error: site\.json is not valid JSON: .+ Correct the file, then reload this page\.$/,
  );
});

test("a plugin that needs options is filled in and switched on from the editor", async (t) => {
  const root = studioProject(t);
  const profile = readProfile(root);
  profile.plugins = {};
  fs.writeFileSync(path.join(root, "site.json"), `${JSON.stringify(profile, null, 2)}\n`);
  let content = await contentParts(root);
  const off = content.parts.filter((part) => part.off).map((part) => part.key);
  for (const key of ["analytics", "comments", "consent", "map", "music", "notice"])
    assert.ok(off.includes(key), `${key} cannot be switched on without options`);
  // The fields to fill in are there, empty, and refused while they are.
  assert.deepEqual(find(content, "options", "music").value, {
    tracks: [{ id: "", title: "", src: "" }],
  });
  const { value } = find(content, "options", "consent");
  assert.deepEqual(value, { policyUrl: "" });
  const save = (options) =>
    saveContentPart(root, "options", "consent", {
      value: options,
      version: content.version,
      enable: true,
    });
  await assert.rejects(save(value), (error) => {
    assert.match(error.message, /^policyUrl: /);
    assert.doesNotMatch(error.message, /site\.json|--options/);
    return true;
  });
  assert.deepEqual(readProfile(root).plugins, {});
  const policyUrl = "https://example.com/privacy";
  await save({ policyUrl });
  assert.deepEqual(readProfile(root).plugins.consent, {
    enabled: true,
    options: { policyUrl },
  });
  content = await contentParts(root);
  assert.equal(find(content, "options", "consent").off, undefined);
  // Off again, the options are kept, and offered when the switch refuses them:
  // here the policy's page is not on the site.
  await updateProfile(root, (candidate) => {
    candidate.plugins.consent = { enabled: false, options: { policyUrl: "/policy" } };
    return candidate;
  });
  const kept = find(await contentParts(root), "options", "consent");
  assert.deepEqual(kept.value, { policyUrl: "/policy" });
  assert.ok(kept.off && kept.filled);
  await assert.rejects(
    updateProfile(root, (candidate) => {
      candidate.plugins.consent.enabled = true;
      return candidate;
    }),
    (error) => {
      assert.equal(error.problem.kind, "options");
      assert.equal(error.problem.extension, "consent");
      assert.match(error.problem.details[0], /^policyUrl: the site has no page at \/policy/);
      return true;
    },
  );
});

test("unsaved text is saved against the files it started from", async (t) => {
  const root = studioProject(t);
  const write = (change) => {
    const profile = readProfile(root);
    change(profile);
    fs.writeFileSync(path.join(root, "site.json"), `${JSON.stringify(profile, null, 2)}\n`);
  };
  const first = await contentParts(root);
  const seo = find(first, "block", "seo");
  let start = startingPoint(null, seo, first.version);
  // Another part changed: the text still rests on what is in the files.
  write((profile) => { profile.site.copyrightYear = 2001; });
  const second = await contentParts(root);
  assert.notEqual(second.version, first.version);
  start = startingPoint(start, find(second, "block", "seo"), second.version);
  assert.equal(start.version, second.version);
  // The same part changed elsewhere: however often the page loads again, the
  // text keeps its old start, and saving it is refused.
  write((profile) => { profile.seo.description = "Changed in another editor."; });
  for (let times = 0; times < 2; times++) {
    const next = await contentParts(root);
    start = startingPoint(start, find(next, "block", "seo"), next.version);
  }
  assert.equal(start.version, second.version);
  await assert.rejects(
    saveContentPart(root, "block", "seo", {
      value: { ...seo.value, description: "Typed before." },
      version: start.version,
    }),
    /changed since this page loaded them/,
  );
  assert.equal(readProfile(root).seo.description, "Changed in another editor.");
  // Discarded, or another part opened: the text is the files' again.
  const last = await contentParts(root);
  assert.equal(startingPoint(null, find(last, "block", "seo"), last.version).version, last.version);
  assert.equal(startingPoint(start, find(last, "block", "site"), last.version).version, last.version);
  // Removed elsewhere, saving would put it back; a block that its template
  // only offers was never there, and is saved with any other template too.
  const gone = { ...seo, gone: true };
  start = startingPoint(null, seo, first.version);
  assert.equal(startingPoint(start, gone, last.version).version, first.version);
  assert.equal(
    startingPoint(start, { ...gone, missing: true }, last.version).version,
    last.version,
  );
});

test("unsaved text stays with its part when the site no longer has it", () => {
  const block = { kind: "block", key: "site" };
  const music = { kind: "options", key: "music", value: { volume: 1 } };
  const map = { kind: "options", key: "map", off: true };
  const ids = (parts) => parts.map(partId);
  assert.deepEqual(ids(listedParts([block, music, map])), ["block:site", "options:music"]);
  assert.deepEqual(ids(listedParts([block, map], { asked: "options:map" })), [
    "block:site",
    "options:map",
  ]);
  // The music plugin was turned off while its options were being edited.
  const kept = listedParts([block, map], { unsaved: music });
  assert.deepEqual(kept, [block, { ...music, gone: true }]);
  // On again, the part itself is back; once discarded, nothing of it stays.
  assert.deepEqual(listedParts([block, music], { unsaved: kept[1] }), [block, music]);
  assert.deepEqual(listedParts(kept), [block]);
});

test("Studio says what keeps a plugin off or a template from being used", async (t) => {
  const root = studioProject(t);
  const write = (profile) =>
    fs.writeFileSync(path.join(root, "site.json"), `${JSON.stringify(profile, null, 2)}\n`);
  const profile = { ...readProfile(root), template: { id: "classic", settings: {} }, plugins: {} };
  write(profile);
  const port = await new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
  const studio = spawn(
    process.execPath,
    [path.join(root, "scripts/studio.mjs"), "--port", String(port)],
    { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
  );
  const ended = new Promise((resolve) => studio.once("exit", resolve));
  try {
    await Promise.race([
      new Promise((resolve) => studio.stdout.once("data", resolve)),
      ended.then(() => assert.fail("Studio did not start")),
    ]);
    const origin = `http://127.0.0.1:${port}`;
    const page = await (await fetch(origin)).text();
    const token = page.match(/name="studio-token" content="([0-9a-f]+)"/)[1];
    const script = await fetch(`${origin}/parts.mjs`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get("content-type"), /^text\/javascript/);
    const press = async (action) => {
      const response = await fetch(`${origin}/api/${action}`, {
        method: "POST",
        headers: { origin, "x-studio-token": token },
        body: "{}",
      });
      return { status: response.status, ...(await response.json()) };
    };
    const notice = await press("plugin/notice/enable");
    assert.equal(notice.status, 400);
    assert.equal(notice.problem.kind, "slot");
    assert.equal(notice.problem.plugin, "notice");
    const consent = await press("plugin/consent/enable");
    assert.equal(consent.status, 400);
    assert.equal(consent.problem.kind, "options");
    assert.equal(consent.problem.extension, "consent");
    assert.deepEqual(readProfile(root), profile);

    const shop = {
      ...profile,
      store: readTemplateSample(root, "tavola").store,
      template: { id: "tavola", settings: {} },
      plugins: { notice: { enabled: true, options: { notices: [{ text: "Closed on Monday" }] } } },
    };
    write(shop);
    const back = await press("template/classic/use");
    assert.equal(back.status, 400);
    assert.deepEqual(
      [back.problem.kind, back.problem.plugin, back.problem.template],
      ["slot", "notice", "classic"],
    );
    assert.deepEqual(readProfile(root), shop);
  } finally {
    studio.kill();
    await ended;
  }
});
